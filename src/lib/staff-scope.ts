import { one } from "./db";
import { HttpError } from "./rbac";
import type { SessionUser } from "./auth";

/**
 * Who a person may see and change in the staff list. The owner and the system admin reach every
 * branch; a branch manager reaches his own branch's staff and nobody else's; everyone else reaches
 * nobody. The users screen filters with this same answer, so a hidden row and a refused request can
 * never disagree.
 */
export type StaffScope = { all: boolean; branchId: string | null };

export function staffScope(user: SessionUser): StaffScope {
  if (user.role === "owner" || user.role === "admin") return { all: true, branchId: null };
  if (user.role === "manager") {
    if (!user.branch_id) throw new HttpError(403, "no_branch");
    return { all: false, branchId: user.branch_id };
  }
  throw new HttpError(403, "forbidden");
}

export type StaffRow = { id: string; branch_id: string | null; role: string; locked: boolean; active: boolean };

/** The account a request names, refused unless it sits inside the caller's staff scope. */
export async function assertStaffTarget(user: SessionUser, targetId: string): Promise<StaffRow> {
  const scope = staffScope(user);
  const row = await one<StaffRow>(
    `select u.id, u.branch_id, u.role, u.active, coalesce(r.locked, false) as locked
       from users u left join roles r on r.key = u.role
      where u.id = $1 and u.voided_at is null`,
    [targetId],
  );
  if (!row) throw new HttpError(404, "user_not_found");
  if (scope.all) return row;
  if (row.branch_id !== scope.branchId) throw new HttpError(403, "branch_forbidden");
  // A manager never reaches an account that outranks his own, even inside his branch.
  if (row.locked || row.role === "owner" || row.role === "admin") throw new HttpError(403, "forbidden");
  return row;
}

/** A role a person may hand out: never one that outranks his own. */
export function assertRoleAssignable(user: SessionUser, roleKey: string, roleLocked: boolean) {
  if (user.role === "owner") return;
  if (roleLocked || roleKey === "owner" || roleKey === "admin") throw new HttpError(403, "role_forbidden");
}

/** A permission a person may hand out: only one he holds himself. */
export function assertWithinOwnPermissions(user: SessionUser, perms: string[]) {
  if (user.role === "owner") return;
  const beyond = perms.filter((p) => !user.perms.includes(p));
  if (beyond.length) throw new HttpError(403, "beyond_own_permissions");
}
