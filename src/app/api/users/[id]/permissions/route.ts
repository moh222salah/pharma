import { q } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { assertRoleAssignable, assertStaffTarget, assertWithinOwnPermissions } from "@/lib/staff-scope";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";
import { ALL_PERMISSIONS, LOCKED_ROLE } from "@/lib/permissions";

export const dynamic = "force-dynamic";

/**
 * Change one person's permissions: their role, and any permission granted or denied to them
 * alone. A denial is stored as a row, so it survives the role's own set changing later.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireEditor();
    assertCan(user, "users.manage");
    const { id } = await params;
    const body = await readJson(req);
    // His branch's staff only, and never an account above him: the same scope the staff list uses.
    const scoped = await assertStaffTarget(user, id);
    const target = (await q<{ id: string; email: string; role: string; locked: boolean }>(
      `select u.id, u.email, u.role, coalesce(r.locked, false) as locked
         from users u left join roles r on r.key = u.role where u.id = $1 and u.voided_at is null`, [scoped.id]))[0];
    if (!target) return fail(404, "user_not_found");
    if (target.locked) return fail(400, "role_locked");

    const nextRole = str(body.role, 40) ?? target.role;
    const roleRow = await q<{ key: string; locked: boolean }>(`select key, locked from roles where key = $1 and voided_at is null`, [nextRole]);
    if (!roleRow.length) return fail(400, "bad_role");
    if (roleRow[0].locked && nextRole !== target.role) return fail(400, "role_locked");
    assertRoleAssignable(user, nextRole, roleRow[0].locked);

    const overrides = Array.isArray(body.overrides) ? body.overrides : [];
    const clean: { perm: string; allowed: boolean }[] = (overrides as any[])
      .filter((o: any) => o && typeof o.perm === "string" && ALL_PERMISSIONS.includes(o.perm) && typeof o.allowed === "boolean")
      .map((o: any) => ({ perm: o.perm as string, allowed: o.allowed as boolean }));
    // Nobody hands out a permission he does not hold himself.
    assertWithinOwnPermissions(user, clean.filter((o) => o.allowed).map((o) => o.perm));

    await q(`update users set role = $2 where id = $1`, [id, nextRole]);
    await q(`delete from user_permissions where user_id = $1`, [id]);
    for (const o of clean) {
      await q(`insert into user_permissions (user_id, perm, allowed) values ($1,$2,$3)`, [id, o.perm, o.allowed]);
    }
    // A role change has to take effect on the screens immediately, so a live session is ended
    // rather than left holding the old permission set in memory.
    if (nextRole !== target.role) await q(`delete from sessions where user_id = $1`, [id]);

    const granted = clean.filter((o) => o.allowed).length;
    const denied = clean.length - granted;
    await audit({
      user, action: "user.permissions", entity: "user", entityId: id,
      summary: `${target.email}: role ${target.role} -> ${nextRole}, ${granted} granted and ${denied} denied for this person`,
      ip: clientIp(req),
    });
    return ok({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
