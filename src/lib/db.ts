import { Pool, type PoolClient } from "pg";
import { cookies } from "next/headers";
import { cache } from "react";
import { createHash } from "node:crypto";
import { unstable_rethrow } from "next/navigation";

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

function sameDatabase(a: string, b: string | undefined) {
  if (!b) return false;
  const key = (v: string) => {
    const u = new URL(v);
    return `${u.hostname.replace("-pooler", "")}:${u.port || "5432"}${u.pathname}`;
  };
  return key(a) === key(b);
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
    // Demo sessions run outside row level security, so the demo database must not be the shop's.
    if (sameDatabase(connectionString, process.env.DATABASE_URL)) throw new Error("DEMO_DATABASE_URL points at the shop's database");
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

/** The signed-in session of the request being served, as the database knows it. */
async function sessionContext(): Promise<string> {
  try {
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    return token ? createHash("sha256").update(token).digest("hex") : "";
  } catch (err) {
    unstable_rethrow(err);
    return "";
  }
}

/** Open a transaction on the shop's database as the application role, so row level security applies
    to all of it. With no session there is no organisation, and every tenant table reads as empty. */
async function beginTenant(client: PoolClient, mode = "") {
  const hash = await sessionContext();
  await client.query(`begin ${mode}; set local role pharma_app; select set_config('app.session', '${hash}', true)`);
}

/** The same for a caller holding its own client. The demo database holds no shop data. */
export async function beginScoped(client: PoolClient, mode = "") {
  if (await sessionIsDemo()) await client.query(`begin ${mode}`);
  else await beginTenant(client, mode);
}

export async function q<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  return tx(async (client) => (await client.query(text, params as any[])).rows as T[]);
}

export async function one<T = any>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}

/** A connection from the same pool the queries use. Open it with beginScoped, never a bare begin. */
export async function connect(): Promise<PoolClient> {
  return (await pool()).connect();
}

async function run<T>(client: PoolClient, begin: (c: PoolClient) => Promise<unknown>, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  try {
    await begin(client);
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

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  // Asked before a connection is taken: asking while holding one needs a second from the same
  // pool, and enough requests doing that together wait on each other until they all time out.
  const demo = await sessionIsDemo();
  const client = await (demo ? demoPool() : mainPool()).connect();
  return run(client, (c) => (demo ? c.query("begin") : beginTenant(c)), fn);
}

/** Sign-in works against the shop's database even while the browser holds a demo session. */
export async function mainTx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  return run(await mainPool().connect(), (c) => beginTenant(c), fn);
}

/** For schema changes only: runs as the table owner, outside row level security. */
export async function ownerTx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  return run(await mainPool().connect(), (c) => c.query("begin"), fn);
}
