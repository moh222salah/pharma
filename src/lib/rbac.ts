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

/**
 * A seller's own records. A cashier (and a pharmacist, who sells the same way) reads the invoices
 * he rang, not a colleague's, even on his own branch; the branch's manager and above read the branch.
 */
const OWN_RECORDS_ROLES = ["cashier", "pharmacist"];

export function ownRecordsOnly(user: SessionUser): boolean {
  return user.role !== LOCKED_ROLE && OWN_RECORDS_ROLES.includes(user.role);
}

/** Refuse a record that is not the caller's own when his role only ever reads its own records. */
export function assertOwnRecord(user: SessionUser, ownerId: string | null | undefined) {
  if (ownRecordsOnly(user) && ownerId !== user.id) throw new HttpError(403, "own_records_only");
}

/** Branch scope: owner may act on any branch, everyone else only their own. */
export function assertBranch(user: SessionUser, branchId: string) {
  if (user.role === LOCKED_ROLE) return;
  if (!user.branch_id || user.branch_id !== branchId) throw new HttpError(403, "branch_forbidden");
}
