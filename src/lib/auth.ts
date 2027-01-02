import { cookies } from "next/headers";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mainPool, one, q, mainTx } from "./db";
import { ALL_PERMISSIONS } from "./permissions";

export const SESSION_COOKIE = "pharma_session";
export const BRANCH_COOKIE = "pharma_branch";
export const ORG_COOKIE = "pharma_org";
const SESSION_HOURS = 12;

export type Role = string;

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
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

export async function createSession(
  userId: string,
  userAgent: string | null,
  impersonatedBy: string | null = null,
  demo = false,
) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_HOURS * 3600 * 1000);
  // The session row always lives in the shop's own database, so the demo flag that binds this
  // session to the demonstration database cannot be forged by a request or lost by a route.
  const org = await mainTx(async (c) => (await c.query<{ org: string }>(
    `select app_create_session($1,$2,$3,$4,$5,$6) as org`,
    [userId, sha256(token), expires, userAgent?.slice(0, 300) ?? null, impersonatedBy, demo],
  )).rows[0].org);
  const store = await cookies();
  // Readable by the page: it keeps each organisation's offline data on a shared device apart.
  store.set(ORG_COOKIE, org, {
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 365 * 24 * 3600,
  });
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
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
  const res = await mainPool().query<{ actor_id: string; actor_name: string; actor_email: string }>(
    `select a.id as actor_id, a.name as actor_name, a.email as actor_email
       from sessions s join users a on a.id = s.impersonated_by
      where s.token_hash = $1 and s.expires_at > now()`,
    [sha256(token)],
  );
  const row = res.rows[0];
  return row ? { actorId: row.actor_id, actorName: row.actor_name, actorEmail: row.actor_email } : null;
}

export { sha256 as sessionHash };

export async function destroySession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await mainPool().query(`delete from sessions where token_hash = $1`, [sha256(token)]);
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
  // The session row is read from the shop's own database, because that is where the demo flag
  // lives; the person and their branch are then read from whichever database this session uses.
  const sessionRes = await mainPool().query<{ user_id: string }>(
    `select user_id from sessions where token_hash = $1 and expires_at > now()`,
    [sha256(token)],
  );
  const sessionRow = sessionRes.rows[0];
  if (!sessionRow) return null;
  const row = await one<SessionUser & { user_perms: { perm: string; allowed: boolean }[]; role_perms: string[] }>(
    `select u.id, u.email, u.name, u.role, u.branch_id,
            b.code as branch_code, b.name_ar as branch_name_ar, b.name_en as branch_name_en,
            ro.name_ar as role_name_ar, ro.name_en as role_name_en, coalesce(ro.locked, false) as role_locked,
            coalesce((select json_agg(json_build_object('perm', up.perm, 'allowed', up.allowed)) from user_permissions up where up.user_id = u.id), '[]') as user_perms,
            coalesce((select json_agg(rp.perm) from role_permissions rp where rp.role_key = u.role), '[]') as role_perms
       from users u
       left join branches b on b.id = u.branch_id
       left join roles ro on ro.key = u.role
      where u.id = $1 and u.active`,
    [sessionRow.user_id],
  );
  if (!row) return null;
  const own = new Map(row.user_perms.map((p) => [p.perm, p.allowed]));
  row.perms = row.role === "owner"
    ? [...ALL_PERMISSIONS]
    : [...new Set([...row.role_perms, ...own.keys()])].filter((p) => own.get(p) ?? true);
  if (row.role === "owner") {
    const chosen = store.get(BRANCH_COOKIE)?.value;
    const branch = chosen && /^[0-9a-f-]{36}$/i.test(chosen)
      ? await one<{ id: string; name_ar: string; name_en: string }>(
          `select id, name_ar, name_en from branches where id = $1 and active and not is_test`, [chosen])
      : null;
    row.active_branch_id = branch?.id ?? null;
    row.active_branch_ar = branch?.name_ar ?? null;
    row.active_branch_en = branch?.name_en ?? null;
  }
  return row;
}
