import { Pool, type PoolClient } from "pg";
import { cookies } from "next/headers";
import { cache } from "react";
import { createHash } from "node:crypto";

declare global {
  // eslint-disable-next-line no-var
  var __pharmaPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __pharmaDemoPool: Pool | undefined;
}

const SESSION_COOKIE = "pharma_session";

function makePool(connectionString: string): Pool {
  return new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
    ssl: connectionString.includes("sslmode=require") || connectionString.includes("neon.tech")
      ? { rejectUnauthorized: false }
      : undefined,
  });
}

/** The shop's own database. Auth and the demo flag are the only things that ever read it in a demo session. */
export function mainPool(): Pool {
  if (!global.__pharmaPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set");
    global.__pharmaPool = makePool(connectionString);
  }
  return global.__pharmaPool;
}

/** The demonstration database a demo account explores. Never the shop's data. */
export function demoPool(): Pool {
  if (!global.__pharmaDemoPool) {
    const connectionString = process.env.DEMO_DATABASE_URL;
    if (!connectionString) throw new Error("DEMO_DATABASE_URL is not set");
    global.__pharmaDemoPool = makePool(connectionString);
  }
  return global.__pharmaDemoPool;
}

/**
 * Whether the session behind this request is a demonstration one. Read from the session row, so a
 * request cannot ask for the shop's database by leaving a cookie out: the binding travels with the
 * session, and a missing session is never a demo one.
 */
const sessionIsDemo = cache(async (): Promise<boolean> => {
  let token: string | undefined;
  try {
    const store = await cookies();
    token = store.get(SESSION_COOKIE)?.value;
  } catch {
    return false;
  }
  if (!token) return false;
  const hash = createHash("sha256").update(token).digest("hex");
  try {
    const res = await mainPool().query(
      `select demo from sessions where token_hash = $1 and expires_at > now()`,
      [hash],
    );
    return !!res.rows[0]?.demo;
  } catch {
    return false;
  }
});

/** The pool every query in this request must use. */
export async function pool(): Promise<Pool> {
  return (await sessionIsDemo()) ? demoPool() : mainPool();
}

export async function q<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await (await pool()).query(text, params as any[]);
  return res.rows as T[];
}

export async function one<T = any>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}

/** A connection from the same pool the queries use, for the few places that need a client. */
export async function connect(): Promise<PoolClient> {
  return (await pool()).connect();
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const client = await connect();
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
