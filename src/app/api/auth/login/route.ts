import { q, one } from "@/lib/db";
import { createSession, verifyPassword } from "@/lib/auth";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, ok, readJson, str } from "@/lib/api";
import { landingPathFor } from "@/lib/shop-settings";
import { shopSettings } from "@/lib/shop-settings-server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await readJson(req);
    const email = str(body.email, 200)?.toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    const ip = clientIp(req);
    if (!email || !password) return fail(400, "missing_fields");

    // Best-effort throttle: 10 failures per email in 15 minutes.
    const recent = await one<{ count: string }>(
      `select count(*)::text as count from login_attempts
        where email = $1 and ok = false and created_at > now() - interval '15 minutes'`,
      [email],
    );
    if (Number(recent?.count ?? 0) >= 10) return fail(429, "too_many_attempts");

    const user = await one<{ id: string; password_hash: string; active: boolean; role: string; name: string }>(
      `select id, password_hash, active, role, name from users where lower(email) = $1`,
      [email],
    );
    const good = !!user && user.active && verifyPassword(password, user.password_hash);
    await q(`insert into login_attempts (email, ip, ok) values ($1,$2,$3)`, [email, ip, good]);
    if (!good || !user) return fail(401, "bad_credentials");

    await createSession(user.id, req.headers.get("user-agent"));
    await audit({ user: { id: user.id, name: user.name, role: user.role } as any, action: "auth.login", entity: "user", entityId: user.id, ip });
    // The landing page travels with the answer, so the form never has to guess it and the shop's
    // switch is honoured on the first screen after signing in.
    const shop = await shopSettings();
    return ok({ ok: true, next: `/${landingPathFor(user, shop.cashierLanding)}` });
  } catch (err) {
    return handleError(err);
  }
}
