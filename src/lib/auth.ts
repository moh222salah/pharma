import { cookies } from "next/headers";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { one, q } from "./db";
import { systemOne, systemQ } from "./system-db";
import { enterTenant } from "./tenant";
import { ALL_PERMISSIONS } from "./permissions";

export const SESSION_COOKIE = "pharma_session";
export const BRANCH_COOKIE = "pharma_branch";
const SESSION_HOURS = 12;

export type Role = string;

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  /** The organization this person belongs to. Every query in the request is fenced to it. */
  org_id: string;
  org_name: string;
  org_slug: string;
  /** May create organizations. Held by the account that owns the installation. */
  platform_admin: boolean;
  branch_id: string | null;
  branch_code: string | null;
  branch_name_ar: string | null;
  branch_name_en: string | null;
  /** The owner's chosen operating branch; null means all branches. */
  active_branch_id?: string | null;
  active_branch_ar?: string | null;
  active_branch_en?: string | null;
  /** The permissions this person holds right now: their role's set, plus their own grants and denials. */
  perms: string[];
  role_name_ar?: string | null;
  role_name_en?: string | null;
  /** True for the owner role, which always holds everything. */
  role_locked?: boolean;
};

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString("base64")}$${key.toString("base64")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [scheme, n, r, p, saltB64, keyB64] = stored.split("$");
    if (scheme !== "scrypt") return false;
    const salt = Buffer.from(saltB64, "base64");
    const expected = Buffer.from(keyB64, "base64");
    const actual = scryptSync(password, salt, expected.length, {
      N: Number(n), r: Number(r), p: Number(p),
    });
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

export async function createSession(userId: string, userAgent: string | null, impersonatedBy: string | null = null) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_HOURS * 3600 * 1000);
  // The organization is taken from the person's own row, never from the caller: a session cannot be
  // minted into an organization its person does not belong to. This runs on the system door because
  // sign-in has no organization yet, and because the session row must exist before one is known.
  const owner = await systemOne<{ org_id: string }>(`select org_id from users where id = $1`, [userId]);
  if (!owner) throw new Error("user_not_found");
  await systemQ(
    `insert into sessions (token_hash, user_id, expires_at, user_agent, impersonated_by, org_id) values ($1,$2,$3,$4,$5,$6)`,
    [sha256(token), userId, expires, userAgent?.slice(0, 300) ?? null, impersonatedBy, owner.org_id],
  );
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
  // Not a credential: it only tells the browser which organization's local storage to open.
  store.set("pharma_org", owner.org_id, { secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires });
  return token;
}

/** The cookie that holds the session of the person who signed in as someone else. */
export const RETURN_COOKIE = "pharma_return";

/**
 * Who the current session belongs to, if it is an impersonated one. The row keeps the original
 * person, so the bar can name him and the exit can put him back exactly where he was.
 */
export async function getImpersonation(): Promise<{ actorId: string; actorName: string; actorEmail: string } | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = await systemOne<{ actor_id: string; actor_name: string; actor_email: string }>(
    `select a.id as actor_id, a.name as actor_name, a.email as actor_email
       from sessions s join users a on a.id = s.impersonated_by and a.org_id = s.org_id
      where s.token_hash = $1 and s.expires_at > now()`,
    [sha256(token)],
  );
  return row ? { actorId: row.actor_id, actorName: row.actor_name, actorEmail: row.actor_email } : null;
}

export { sha256 as sessionHash };

export async function destroySession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  // Signing out happens with a token, not with a session: it must work for an expired one too.
  if (token) await systemQ(`delete from sessions where token_hash = $1`, [sha256(token)]);
  store.delete(SESSION_COOKIE);
}

/**
 * What a person may do: their role's permissions, with their own grants added and their own
 * denials taken away. A denial on the role wins over nothing else, because it is stored per person.
 */
export async function effectivePermissions(userId: string, role: string): Promise<string[]> {
  if (role === "owner") return [...ALL_PERMISSIONS];
  const rows = await q<{ perm: string }>(
    `select coalesce(u.perm, r.perm) as perm
       from (select perm, allowed from user_permissions where user_id = $1) u
       full join (select perm from role_permissions where role_key = $2) r on r.perm = u.perm
      where coalesce(u.allowed, true)`,
    [userId, role],
  );
  return rows.map((r) => r.perm);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  // Every API call and page starts here, so it is one query, not four. It goes through the session
  // function because a session is what tells us the organization; that function is the only way to
  // read a person before their organization is known.
  const row = await systemOne<{
    o_user_id: string; o_org_id: string; o_email: string; o_name: string; o_role: string;
    o_branch_id: string | null; o_active: boolean; o_impersonated_by: string | null;
    o_user_perms: { perm: string; allowed: boolean }[]; o_role_perms: string[] | null;
    o_branch_code: string | null; o_branch_name_ar: string | null; o_branch_name_en: string | null;
    o_role_name_ar: string | null; o_role_name_en: string | null; o_role_locked: boolean | null;
    o_org_name: string; o_org_slug: string; o_platform_admin: boolean;
  }>(`select * from app_session($1)`, [sha256(token)]);
  if (!row) return null;

  const own = new Map((row.o_user_perms ?? []).map((p) => [p.perm, p.allowed]));
  const rolePerms = row.o_role_perms ?? [];
  const perms = row.o_role === "owner"
    ? [...ALL_PERMISSIONS]
    : [...new Set([...rolePerms, ...own.keys()])].filter((p) => own.get(p) ?? true);

  const user: SessionUser = {
    id: row.o_user_id,
    email: row.o_email,
    name: row.o_name,
    role: row.o_role,
    org_id: row.o_org_id,
    org_name: row.o_org_name,
    org_slug: row.o_org_slug,
    platform_admin: !!row.o_platform_admin,
    branch_id: row.o_branch_id,
    branch_code: row.o_branch_code,
    branch_name_ar: row.o_branch_name_ar,
    branch_name_en: row.o_branch_name_en,
    perms,
    role_name_ar: row.o_role_name_ar,
    role_name_en: row.o_role_name_en,
    role_locked: !!row.o_role_locked,
  };

  // From here to the end of the request, the database answers only for this organization.
  enterTenant({ orgId: user.org_id, userId: user.id });

  if (user.role === "owner") {
    const chosen = store.get(BRANCH_COOKIE)?.value;
    // The branch a person switched to has to be one of their own organization's branches, or the
    // cookie would be a way to name a branch that belongs to somebody else.
    const branch = chosen && /^[0-9a-f-]{36}$/i.test(chosen)
      ? await one<{ id: string; name_ar: string; name_en: string }>(
          `select id, name_ar, name_en from branches where id = $1 and org_id = $2 and active and not is_test`,
          [chosen, user.org_id],
        )
      : null;
    user.active_branch_id = branch?.id ?? null;
    user.active_branch_ar = branch?.name_ar ?? null;
    user.active_branch_en = branch?.name_en ?? null;
  }
  return user;
}
