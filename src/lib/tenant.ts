import { AsyncLocalStorage } from "node:async_hooks";
import type { PoolClient } from "pg";

/**
 * The organization a request is allowed to touch, carried through the whole request.
 *
 * The database decides what a request may read, and it decides it from one thing only: the
 * `app.org_id` setting on its transaction. This module is how that setting is filled - once, by
 * whoever resolved the session - and how every query after it knows which organization it belongs
 * to. An empty `orgId` is a real answer: it means the request has no organization, and the
 * database then matches no row anywhere, which is what a forgotten scope should look like.
 */
export type TenantContext = {
  /** The organization this request may read and write. Empty string means "no organization". */
  orgId: string;
  /** The person making the request, when there is one. Written into the transaction for the audit trail. */
  userId: string | null;
  /** The connection that already carries this organization's transaction, when one is open. */
  client?: PoolClient;
};

const store = new AsyncLocalStorage<TenantContext>();

export function tenantContext(): TenantContext | null {
  return store.getStore() ?? null;
}

/** Run a block inside a context, and leave the caller's context untouched when it returns. */
export function runWithTenant<T>(ctx: TenantContext, fn: () => Promise<T>): Promise<T> {
  return store.run(ctx, fn);
}

/**
 * Adopt an organization for the rest of this request. Called exactly once per request, by
 * `getSessionUser`, right after the session resolves - before it, a request has no organization
 * and can read nothing; after it, every query is scoped by the database itself.
 */
export function enterTenant(ctx: TenantContext): void {
  store.enterWith(ctx);
}

export function currentOrgId(): string {
  return tenantContext()?.orgId ?? "";
}

/**
 * The organization of the request, taken from the session cookie it carries.
 *
 * A route handler is not a place where a context can be adopted once and inherited: the runtime
 * resumes each awaited step in its own execution context, so a value set inside `getSessionUser`
 * does not reach the code after it. The database layer therefore asks the cookie itself, which is
 * the one thing every query in a request shares. The answer is memoized for a second and a half -
 * long enough that a screen's ten queries cost one lookup, short enough that signing out, being
 * retired, or switching organization is felt immediately.
 */
type ScopeCache = Map<string, { at: number; ctx: TenantContext }>;
const globalCache = globalThis as unknown as { __pharmaScopeCache?: ScopeCache };
const cache: ScopeCache = (globalCache.__pharmaScopeCache ??= new Map());

export async function sessionScope(): Promise<TenantContext> {
  const { cookies } = await import("next/headers");
  const store = await cookies();
  const token = store.get("pharma_session")?.value;
  if (!token) return { orgId: "", userId: null };
  const { createHash } = await import("node:crypto");
  const hash = createHash("sha256").update(token).digest("hex");
  const hit = cache.get(hash);
  if (hit && Date.now() - hit.at < 1500) return hit.ctx;
  const { systemOne } = await import("./system-db");
  const row = await systemOne<{ o_org_id: string; o_user_id: string }>(`select * from app_session($1)`, [hash]);
  const ctx: TenantContext = { orgId: row?.o_org_id ?? "", userId: row?.o_user_id ?? null };
  if (cache.size > 500) cache.clear();
  cache.set(hash, { at: Date.now(), ctx });
  return ctx;
}
