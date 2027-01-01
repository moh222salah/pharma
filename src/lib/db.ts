import { Pool, type PoolClient } from "pg";
import { runWithTenant, sessionScope, tenantContext } from "./tenant";

declare global {
  // eslint-disable-next-line no-var
  var __pharmaPool: Pool | undefined;
}

/**
 * The role every ordinary query runs as. It owns nothing and may not bypass row-level security, so
 * the policies in 045_multi_tenant.sql apply to it. The connection itself is the database owner,
 * because that is the only credential the deployment has; the transaction downgrades to this role
 * before it touches a table, so a query cannot run with the owner's freedom even by accident.
 */
const RLS_ROLE = process.env.PHARMA_RLS_ROLE || "pharma_app";

export function pool(): Pool {
  if (!global.__pharmaPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set");
    global.__pharmaPool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
      ssl: connectionString.includes("sslmode=require") || connectionString.includes("neon.tech")
        ? { rejectUnauthorized: false }
        : undefined,
    });
  }
  return global.__pharmaPool;
}

/**
 * One scoped transaction: the role drops to the application role, the organization of this request
 * is written where the policies read it, and the work runs inside that.
 *
 * A transaction that cannot take the role fails here rather than running unscoped, and a request
 * with no organization sets an empty one, which matches no row - both failures point the same way,
 * at nothing.
 */
export async function scoped<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  // An explicit context wins (provisioning, tests, a background job); otherwise the request's own
  // session answers, and a request with no session gets an empty organization, which sees nothing.
  const ctx = tenantContext() ?? (await sessionScope());
  if (ctx?.client) return fn(ctx.client);
  const client = await pool().connect();
  const orgId = ctx?.orgId ?? "";
  const userId = ctx?.userId ?? "";
  try {
    await client.query("begin");
    await client.query(
      `select set_config('role', $1, true),
              set_config('app.org_id', $2, true),
              set_config('app.user_id', $3, true)`,
      [RLS_ROLE, orgId, userId],
    );
    const out = await runWithTenant({ orgId, userId: ctx?.userId ?? null, client }, () => fn(client));
    await client.query("commit");
    return out;
  } catch (err) {
    try {
      await client.query("rollback");
    } catch {
      /* the transaction is already gone; the original error is the one that matters */
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function q<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  return scoped(async (c) => {
    const res = await c.query(text, params as any[]);
    return res.rows as T[];
  });
}

export async function one<T = any>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  return scoped(fn);
}

/** A whole request's work on one connection, for a caller that holds several queries together. */
export async function withClient<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  return scoped(fn);
}
