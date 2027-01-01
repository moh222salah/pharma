import { cookies } from "next/headers";
import { one } from "@/lib/db";
import { assertCan, HttpError } from "@/lib/rbac";
import { assertStaffTarget, staffScope } from "@/lib/staff-scope";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, ok, requireEditor, requireUser } from "@/lib/api";
import { resetDemoDatabase } from "@/lib/demo-reset";
import { createSession, getImpersonation, RETURN_COOKIE, SESSION_COOKIE, sessionHash } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Sign in as another person without a password. This is impersonation, so it is fenced on every
 * side: only the owner and the system admin may do it, an admin can never become the owner, the
 * account has to be one the caller could already see and change, it must be active, and the
 * session it creates is that person's own session - same permissions, same branch, same refusals.
 * Both the entry and the exit are written to the audit log.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireEditor();
    assertCan(user, "users.manage");
    if (user.role !== "owner" && user.role !== "admin") return fail(403, "forbidden");
    if (await getImpersonation()) return fail(400, "already_impersonating");

    const { id } = await ctx.params;
    if (id === user.id) return fail(400, "cannot_impersonate_self");
    // Same scope the staff list uses: a person the caller cannot see is a person he cannot become.
    staffScope(user);
    const target = await assertStaffTarget(user, id);
    if (!target.active) return fail(403, "user_inactive");
    // An admin is never the owner, and nobody becomes a locked role.
    if (target.locked || target.role === "owner") {
      if (user.role !== "owner") return fail(403, "role_forbidden");
    }

    const store = await cookies();
    const mine = store.get(SESSION_COOKIE)?.value;
    if (!mine) return fail(401, "no_session");
    const stillMine = await one<{ user_id: string }>(
      `select user_id from sessions where token_hash = $1 and expires_at > now()`,
      [sessionHash(mine)],
    );
    if (!stillMine || stillMine.user_id !== user.id) return fail(401, "no_session");

    const targetRow = await one<{ name: string; email: string; demo: boolean }>(
      `select name, email, demo from users where id = $1`, [id]);
    // Becoming a demonstration account means becoming its session too, so the administrator who
    // looks through it sees exactly what a visitor sees: the demo database, never the shop's rows.
    if (targetRow?.demo) await resetDemoDatabase();
    await createSession(id, req.headers.get("user-agent"), user.id, !!targetRow?.demo);
    // The way back is this exact session, kept in its own httpOnly cookie.
    store.set(RETURN_COOKIE, mine, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: new Date(Date.now() + 12 * 3600 * 1000),
    });

    await audit({
      user, action: "user.impersonate.start", entity: "user", entityId: id,
      summary: `${user.email} signed in as ${targetRow?.email ?? id} (${targetRow?.name ?? ""})`,
      ip: clientIp(req),
    });
    return ok({ ok: true, as: targetRow?.email ?? id });
  } catch (err) {
    return handleError(err);
  }
}
