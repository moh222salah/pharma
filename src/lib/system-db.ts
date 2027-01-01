import { Pool } from "pg";

declare global {
  // eslint-disable-next-line no-var
  var __pharmaSystemPool: Pool | undefined;
}

/**
 * Owner-level access, for the few operations that run before an organization is known or above
 * every organization. This is the only door in the application that is not fenced by row-level
 * security, so it is deliberately small and every use is named here and in docs/MULTI-TENANT.md:
 *
 *   1. sign-in            - finding which organizations an email belongs to (app_login_users).
 *   2. session resolution - turning a session token into a person and their organization (app_session).
 *   3. the schema repair  - additive DDL, which no application role may run.
 *   4. provisioning       - creating an organization, its owner, first branch and settings at once.
 *   5. health             - one query that must answer even when the tenant schema is not applied yet.
 *
 * Nothing that reads or writes shop content may use it. The isolation test asserts that every
 * tenant table is invisible through the scoped client, so a mistake here shows up as a failing
 * test rather than as a leak.
 */
export function systemPool(): Pool {
  if (!global.__pharmaSystemPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set");
    global.__pharmaSystemPool = new Pool({
      connectionString,
      max: 2,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
      ssl: connectionString.includes("sslmode=require") || connectionString.includes("neon.tech")
        ? { rejectUnauthorized: false }
        : undefined,
    });
  }
  return global.__pharmaSystemPool;
}

export async function systemQ<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await systemPool().query(text, params as any[]);
  return res.rows as T[];
}

export async function systemOne<T = any>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await systemQ<T>(text, params);
  return rows[0] ?? null;
}

export async function systemTx<T>(fn: (c: import("pg").PoolClient) => Promise<T>): Promise<T> {
  const client = await systemPool().connect();
  try {
    await client.query("begin");
    const out = await fn(client);
    await client.query("commit");
    return out;
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}
