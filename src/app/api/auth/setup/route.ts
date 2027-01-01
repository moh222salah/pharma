import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { tx } from "@/lib/db";
import { hashPassword, createSession } from "@/lib/auth";
import { clientIp } from "@/lib/audit";

export const dynamic = "force-dynamic";

const clean = (v: unknown, max: number) => typeof v === "string" ? v.trim().slice(0, max) : "";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const pharmacyAr = clean(body.pharmacy_name_ar, 100);
    const pharmacyEn = clean(body.pharmacy_name_en, 100) || pharmacyAr;
    const branchAr = clean(body.branch_name_ar, 100) || pharmacyAr;
    const branchEn = clean(body.branch_name_en, 100) || pharmacyEn;
    const address = clean(body.address, 300);
    const phone = clean(body.phone, 40);
    const whatsapp = clean(body.whatsapp, 40);
    const ownerName = clean(body.owner_name, 100);
    const email = clean(body.email, 200).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    if (!pharmacyAr || !ownerName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12) {
      return NextResponse.json({ error: "invalid_fields" }, { status: 400 });
    }
    if (phone && phone.replace(/\D/g, "").length < 8) {
      return NextResponse.json({ error: "invalid_phone" }, { status: 400 });
    }

    const ownerId = randomUUID();
    const branchId = randomUUID();
    const passwordHash = hashPassword(password);
    const ip = clientIp(req);

    // This installation currently has a single global shop/settings model, not tenant isolation.
    // Bootstrap is therefore allowed only on a genuinely empty database. Never turn a live shop
    // into another customer's shop or expose its existing data through a second owner account.
    const created = await tx(async (c) => {
      await c.query("select pg_advisory_xact_lock(hashtext('pharma:first-run-bootstrap'))");
      const existing = await c.query("select (select count(*) from users)::int as users, (select count(*) from branches)::int as branches");
      if (existing.rows[0].users > 0 || existing.rows[0].branches > 0) return false;
      await c.query(
        "insert into branches (id, code, short_code, name_ar, name_en, address, phone) values ($1,'B1','B1',$2,$3,$4,$5)",
        [branchId, branchAr, branchEn, address || null, phone || null],
      );
      await c.query(
        "insert into users (id,email,name,password_hash,role,branch_id,active) values ($1,$2,$3,$4,'owner',$5,true)",
        [ownerId, email, ownerName, passwordHash, branchId],
      );
      const settings = [
        ["shop", { name_ar: pharmacyAr, name_en: pharmacyEn, whatsapp, currency: "EGP" }],
        ["main_branch", branchId],
        ["receipt", { header_ar: pharmacyAr, header_en: pharmacyEn, footer_ar: "شكراً لتعاملكم معنا", footer_en: "Thank you", show_address: true, show_phone: true }],
        ["cashier_landing", "pos"],
      ] as const;
      for (const [key, value] of settings) {
        await c.query("insert into settings (key,value) values ($1,$2::jsonb)", [key, JSON.stringify(value)]);
      }
      await c.query(
        "insert into audit_log (actor_id,actor_name,role,action,entity,entity_id,summary,ip) values ($1,$2,'owner','setup.complete','pharmacy',$3,$4,$5)",
        [ownerId, ownerName, branchId, pharmacyAr, ip],
      );
      return true;
    });
    if (!created) return NextResponse.json({ error: "setup_unavailable" }, { status: 409 });
    await createSession(ownerId, req.headers.get("user-agent"));
    return NextResponse.json({ ok: true, next: "/pos" }, { status: 201 });
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === "23505") return NextResponse.json({ error: "email_exists" }, { status: 409 });
    console.error("[first-run-setup]", error);
    return NextResponse.json({ error: "setup_failed" }, { status: 500 });
  }
}
