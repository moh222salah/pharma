import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { BRANCH_COOKIE } from "@/lib/auth";
import { q } from "@/lib/db";
import { assertCan, can } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    // Switching branches is an owner's and a manager's work. Anyone else reads only the branch they
    // are on, and the answer never carries the rest: a gate on the button alone would still hand the
    // whole branch list to anyone who asked the endpoint directly.
    const canManage = can(user, "branches.manage");
    const rows = await q(
      `select id, code, short_code, name_ar, name_en, address, phone, active
         from branches
        where not is_test and ($1::boolean or id = $2::uuid)
        order by sort_index, code`,
      [canManage, user.branch_id ?? user.active_branch_id ?? null],
    );
    const main = await q<{ id: string }>(`select value #>> '{}' as id from settings where key = 'main_branch'`);
    return ok({
      branches: rows,
      main_id: main[0]?.id ?? null,
      active_id: user.role === "owner" ? user.active_branch_id ?? null : user.branch_id,
      can_manage: canManage,
    });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireEditor();
    assertCan(user, "branches.manage");
    const body = await readJson(req);
    const code = str(body.code, 20);
    const nameAr = str(body.name_ar, 120);
    const nameEn = str(body.name_en, 120) ?? nameAr;
    if (!code || !nameAr) return fail(400, "missing_fields");
    const id = randomUUID();
    await q(
      `insert into branches (id, code, name_ar, name_en, address, phone) values ($1,$2,$3,$4,$5,$6)`,
      [id, code, nameAr, nameEn, str(body.address, 300), str(body.phone, 40)],
    );
    await audit({ user, action: "branch.create", entity: "branch", entityId: id, summary: nameAr, ip: clientIp(req) });
    return ok({ ok: true, id });
  } catch (err) {
    return handleError(err);
  }
}

/** Choose the branch this device operates on, or name the main branch. Owner only. */
export async function PATCH(req: Request) {
  try {
    const user = await requireEditor();
    assertCan(user, "branches.manage");
    const body = await readJson(req);
    const id = str(body.branch_id, 64);
    if (id) {
      const found = await q(`select 1 from branches where id::text = $1 and active and not is_test`, [id]);
      if (!found.length) return fail(404, "not_found");
    }
    if (body.action === "contact") {
      // The two lines that can ride on a receipt. Kept on the branch itself, not copied onto a
      // setting, so a branch renamed or re-addressed once is right everywhere at once.
      if (!id) return fail(400, "missing_fields");
      const address = str(body.address, 300);
      const phone = str(body.phone, 40);
      await q(`update branches set address = $2, phone = $3 where id::text = $1 and not is_test`, [id, address, phone]);
      await audit({
        user, action: "branch.contact", entity: "branch", entityId: id,
        summary: `${address ?? "—"} · ${phone ?? "—"}`, ip: clientIp(req),
      });
      return ok({ ok: true, address, phone });
    }
    if (body.action === "main") {
      if (!id) return fail(400, "missing_fields");
      await q(
        `insert into settings (key, value) values ('main_branch', to_jsonb($1::text))
         on conflict (org_id, key) do update set value = excluded.value, updated_at = now()`,
        [id],
      );
      await audit({ user, action: "branch.main", entity: "branch", entityId: id, summary: "main branch", ip: clientIp(req) });
    } else {
      const store = await cookies();
      if (id) store.set(BRANCH_COOKIE, id, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
      else store.delete(BRANCH_COOKIE);
    }
    return ok({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
