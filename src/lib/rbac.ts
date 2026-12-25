import type { SessionUser } from "./auth";
import { ALL_PERMISSIONS, LOCKED_ROLE } from "./permissions";

export type Permission = string;

export { ALL_PERMISSIONS };

/**
 * Whether a signed-in person holds a permission. The owner role is locked: it holds every
 * permission the app defines and cannot lose one, so there is always a way back in.
 */
export function can(user: SessionUser | null | undefined, permission: Permission): boolean {
  if (!user) return false;
  if (user.role === LOCKED_ROLE) return true;
  return Array.isArray(user.perms) && user.perms.includes(permission);
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function assertCan(user: SessionUser, permission: Permission) {
  if (!can(user, permission)) throw new HttpError(403, "forbidden");
}

/** Branch scope: owner may act on any branch, everyone else only their own. */
export function assertBranch(user: SessionUser, branchId: string) {
  if (user.role === LOCKED_ROLE) return;
  if (!user.branch_id || user.branch_id !== branchId) throw new HttpError(403, "branch_forbidden");
}
