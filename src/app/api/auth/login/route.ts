import { q, one } from "@/lib/db";
import { createSession, verifyPassword } from "@/lib/auth";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, ok, readJson, str } from "@/lib/api";
import { landingPathFor } from "@/lib/shop-settings";
import { shopSettings } from "@/lib/shop-settings-server";
import { after } from "next/server";
import { resetDemoDatabase } from "@/lib/demo-reset";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await readJson(req);
    const email = str(body.email, 200)?.toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    const ip = clientIp(req);
    if (!email || !password) return fail(400, "missing_fields");

    // Best-effort throttle over 15 minutes. The tight limit is per account and address together,
    // so a stranger cannot lock the owner out by typing their email; the wider two limits
    // still stop guessing across many accounts or from many addresses.
    const recent = await one<{ pair: number; address: number; account: number }>(
      `select count(*) filter (where email = $1 and ip is not distinct from $2)::int as pair,
              count(*) filter (where ip = $2)::int as address,
              count(*) filter (where email = $1)::int as account
         from login_attempts
        where ok = false and created_at > now() - interval '15 minutes'
          and (email = $1 or ip = $2)`,
      [email, ip],
    );
    if (recent && (recent.pair >= 10 || recent.address >= 50 || recent.account >= 100)) {
      return fail(429, "too_many_attempts");
    }

    const user = await one<{ id: string; password_hash: string; active: boolean; role: string; name: string; demo: boolean }>(
      `select id, password_hash, active, role, name, demo from users where lower(email) = $1`,
      [email],
    );
    const good = !!user && user.active && verifyPassword(password, user.password_hash);
    await q(`insert into login_attempts (email, ip, ok) values ($1,$2,$3)`, [email, ip, good]);
    if (!good || !user) return fail(401, "bad_credentials");

    // A demonstration account starts from the reference state every time it signs in, so its
    // exploration never accumulates and every visitor sees the same complete system.
    // The restore runs after the answer goes out, so the form opens at once. Readers keep the
    // previous snapshot until it commits, and a demo account cannot have changed anything for it
    // to lose, so nothing is ever shown half-restored.
    if (user.demo) after(() => resetDemoDatabase());
    await createSession(user.id, req.headers.get("user-agent"), null, !!user.demo);
    await audit({ user: { id: user.id, name: user.name, role: user.role } as any, action: "auth.login", entity: "user", entityId: user.id, ip });
    // The landing page travels with the answer, so the form never has to guess it and the shop's
    // switch is honoured on the first screen after signing in.
    const shop = await shopSettings();
    return ok({ ok: true, next: `/${landingPathFor(user, shop.cashierLanding)}` });
  } catch (err) {
    return handleError(err);
  }
}
