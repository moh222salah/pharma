import { cookies } from "next/headers";
import { systemOne, systemQ } from "@/lib/system-db";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, ok } from "@/lib/api";
import { RETURN_COOKIE, SESSION_COOKIE, sessionHash } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Back to my own account. The impersonated session is deleted, the session that started it is put
 * back in the cookie, and the exit is audited against the person who returns - not against the
 * person he was acting as.
 */
export async function POST(req: Request) {
  try {
    const store = await cookies();
    const current = store.get(SESSION_COOKIE)?.value;
    const back = store.get(RETURN_COOKIE)?.value;
    if (!current || !back) return fail(400, "not_impersonating");

    const acting = await systemOne<{ user_id: string; impersonated_by: string | null; as_name: string | null }>(
      `select s.user_id, s.impersonated_by, u.name as as_name
         from sessions s left join users u on u.id = s.user_id
        where s.token_hash = $1`,
      [sessionHash(current)],
    );
    if (!acting?.impersonated_by) return fail(400, "not_impersonating");

    const mine = await systemOne<{ user_id: string; name: string; role: string; email: string }>(
      `select s.user_id, u.name, u.role, u.email
         from sessions s join users u on u.id = s.user_id
        where s.token_hash = $1 and s.expires_at > now()`,
      [sessionHash(back)],
    );
    if (!mine) {
      // The way back expired: end the impersonation anyway rather than leave him inside someone else.
      await systemQ(`delete from sessions where token_hash = $1`, [sessionHash(current)]);
      store.delete(SESSION_COOKIE);
      store.delete(RETURN_COOKIE);
      return fail(401, "return_session_expired");
    }

    await systemQ(`delete from sessions where token_hash = $1`, [sessionHash(current)]);
    store.set(SESSION_COOKIE, back, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: new Date(Date.now() + 12 * 3600 * 1000),
    });
    store.delete(RETURN_COOKIE);

    await audit({
      user: { id: mine.user_id, name: mine.name, role: mine.role, email: mine.email } as any,
      action: "user.impersonate.end", entity: "user", entityId: acting.user_id,
      summary: `${mine.email} returned from ${acting.as_name ?? acting.user_id}`,
      ip: clientIp(req),
    });
    return ok({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
