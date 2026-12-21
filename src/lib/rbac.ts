import type { Role, SessionUser } from "./auth";

export type Permission =
  | "pos.sell"
  | "returns.create"
  | "products.read"
  | "products.write"
  | "prices.write"
  | "stock.receive"
  | "stock.adjust"
  | "shifts.own"
  | "reports.branch"
  | "reports.all"
  | "users.manage"
  | "branches.manage"
  | "audit.read"
  | "settings.manage";

const MATRIX: Record<Role, Permission[]> = {
  owner: [
    "pos.sell", "returns.create", "products.read", "products.write", "prices.write",
    "stock.receive", "stock.adjust", "shifts.own", "reports.branch", "reports.all",
    "users.manage", "branches.manage", "audit.read", "settings.manage",
  ],
  manager: [
    "pos.sell", "returns.create", "products.read", "stock.receive", "stock.adjust",
    "shifts.own", "reports.branch", "audit.read",
  ],
  cashier: ["pos.sell", "products.read", "shifts.own"],
};

export function can(role: Role, permission: Permission): boolean {
  return MATRIX[role]?.includes(permission) ?? false;
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function assertCan(user: SessionUser, permission: Permission) {
  if (!can(user.role, permission)) throw new HttpError(403, "forbidden");
}

/** Branch scope: owner may act on any branch, everyone else only their own. */
export function assertBranch(user: SessionUser, branchId: string) {
  if (user.role === "owner") return;
  if (!user.branch_id || user.branch_id !== branchId) throw new HttpError(403, "branch_forbidden");
}
