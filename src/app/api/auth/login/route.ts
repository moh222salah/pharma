import { q, one } from "@/lib/db";
import { systemQ } from "@/lib/system-db";
import { createSession, verifyPassword } from "@/lib/auth";
import { enterTenant, runWithTenant } from "@/lib/tenant";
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

    // One email may exist in more than one organization. The sign-in function is the only door that
    // can see that, because at this point the request has no organization at all.
    const candidates = await systemQ<{
      o_user_id: string; o_org_id: string; o_password_hash: string; o_active: boolean;
      o_role: string; o_name: string; o_org_name: string; o_org_slug: string;
    }>(`select * from app_login_users($1)`, [email]);
    const wanted = str(body.org, 60)?.toLowerCase() ?? null;
    const matches = wanted ? candidates.filter((c) => c.o_org_slug === wanted) : candidates;

    // More than one organization and no choice made: answer with the choices instead of guessing
    // which shop the person meant.
    if (!wanted && candidates.length > 1) {
      return fail(409, "org_required", {
        orgs: candidates.map((c) => ({ slug: c.o_org_slug, name: c.o_org_name })),
      });
    }

    const user = matches[0] ?? null;
    const good = !!user && user.o_active && verifyPassword(password, user.o_password_hash);
    await q(`insert into login_attempts (email, ip, ok) values ($1,$2,$3)`, [email, ip, good]);
    if (!good || !user) return fail(401, "bad_credentials");

    // From here the request has an organization, and every query it makes is fenced to it.
    enterTenant({ orgId: user.o_org_id, userId: user.o_user_id });

    await createSession(user.o_user_id, req.headers.get("user-agent"));
    await runWithTenant({ orgId: user.o_org_id, userId: user.o_user_id }, () => audit({
      user: {
        id: user.o_user_id, name: user.o_name, role: user.o_role, email,
        org_id: user.o_org_id, org_name: user.o_org_name, org_slug: user.o_org_slug,
      } as any,
      action: "auth.login", entity: "user", entityId: user.o_user_id, ip,
    }));
    // The landing page travels with the answer, so the form never has to guess it and the shop's
    // switch is honoured on the first screen after signing in.
    const shop = await shopSettings();
    return ok({ ok: true, next: `/${landingPathFor({ role: user.o_role }, shop.cashierLanding)}` });
  } catch (err) {
    return handleError(err);
  }
}
