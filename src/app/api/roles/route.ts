import { q } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";
import { ALL_PERMISSIONS, LOCKED_ROLE, ROLE_TEMPLATES } from "@/lib/permissions";

export const dynamic = "force-dynamic";

/** The role list the matrix is built from: every role with the permissions it holds. */
export async function GET() {
  try {
    const user = await requireUser();
    assertCan(user, "users.manage");
    const roles = await q<{ key: string; name_ar: string; name_en: string; is_system: boolean; locked: boolean }>(
      `select key, name_ar, name_en, is_system, locked from roles where voided_at is null order by locked desc, is_system desc, name_ar`,
    );
    const perms = await q<{ role_key: string; perm: string }>(`select role_key, perm from role_permissions`);
    return ok({
      roles: roles.map((r) => ({
        ...r,
        perms: r.locked ? ALL_PERMISSIONS : perms.filter((p) => p.role_key === r.key).map((p) => p.perm),
      })),
      all: ALL_PERMISSIONS,
      templates: ROLE_TEMPLATES,
    });
  } catch (err) {
    return handleError(err);
  }
}

/**
 * Create a role or change the permissions of one. The owner role is locked: it always holds
 * everything, so it is refused here rather than being quietly left as it was.
 */
export async function POST(req: Request) {
  try {
    const user = await requireEditor();
    assertCan(user, "users.manage");
    // A role is shop-wide, not a branch's: only the owner and the system admin define one.
    if (user.role !== "owner" && user.role !== "admin") return fail(403, "roles_owner_only");
    const body = await readJson(req);
    const key = str(body.key, 40);
    const nameAr = str(body.name_ar, 60);
    const nameEn = str(body.name_en, 60);
    const wanted = Array.isArray(body.perms) ? body.perms.filter((p: unknown): p is string => typeof p === "string") : [];
    const perms: string[] = Array.from(new Set(wanted.filter((p: string) => ALL_PERMISSIONS.includes(p))));
    if (key === LOCKED_ROLE) return fail(400, "role_locked");
    if (!nameAr || !nameEn) return fail(400, "missing_fields");

    if (key) {
      const existing = await q<{ key: string; locked: boolean }>(`select key, locked from roles where key = $1`, [key]);
      if (!existing.length) return fail(404, "role_not_found");
      if (existing[0].locked) return fail(400, "role_locked");
      await q(`update roles set name_ar = $2, name_en = $3 where key = $1`, [key, nameAr, nameEn]);
      const before = await q<{ perm: string }>(`select perm from role_permissions where role_key = $1`, [key]);
      await q(`delete from role_permissions where role_key = $1`, [key]);
      for (const p of perms) await q(`insert into role_permissions (org_id, role_key, perm) values (app_current_org(), $1, $2) on conflict do nothing`, [key, p]);
      const added = perms.filter((p) => !before.some((b) => b.perm === p));
      const removed = before.map((b) => b.perm).filter((p) => !perms.includes(p));
      await audit({
        user, action: "role.update", entity: "role", entityId: key,
        summary: `${nameEn}: ${perms.length} permissions, +${added.length} -${removed.length}`,
        ip: clientIp(req),
      });
      return ok({ ok: true, key });
    }

    // A new role's key is derived from its English name so it reads in the database as what it is.
    const base = nameEn.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30) || "role";
    let newKey = base;
    for (let i = 2; i < 50; i++) {
      const clash = await q(`select 1 from roles where key = $1`, [newKey]);
      if (!clash.length) break;
      newKey = `${base}_${i}`;
    }
    await q(`insert into roles (key, name_ar, name_en, is_system, locked) values ($1,$2,$3,false,false)`, [newKey, nameAr, nameEn]);
    for (const p of perms) await q(`insert into role_permissions (org_id, role_key, perm) values (app_current_org(), $1, $2) on conflict do nothing`, [newKey, p]);
    await audit({
      user, action: "role.create", entity: "role", entityId: newKey,
      summary: `${nameEn} (${nameAr}) with ${perms.length} permissions`, ip: clientIp(req),
    });
    return ok({ ok: true, key: newKey });
  } catch (err) {
    return handleError(err);
  }
}
