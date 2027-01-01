import { demoPool } from "./db";

/**
 * A demonstration account starts every visit from the same state: the same shelf, the same week of
 * trading, the same conversations. The reference copy lives in a `demo_ref` schema inside the demo
 * database, so a reset is a truncate and a copy, not a rebuild of the whole catalogue.
 */
const REF = "demo_ref";
const VOLATILE = new Set(["sessions", "login_attempts"]);

export async function resetDemoDatabase(): Promise<{ tables: number; ms: number }> {
  const started = Date.now();
  const client = await demoPool().connect();
  try {
    const tables = (
      await client.query<{ tablename: string }>(
        `select tablename from pg_tables where schemaname = 'public' order by tablename`,
      )
    ).rows.map((r) => r.tablename);
    if (!tables.length) throw new Error("demo database has no tables to reset");

    await client.query("begin");
    await client.query(`create schema if not exists ${REF}`);
    for (const t of tables) {
      await client.query(`create table if not exists ${REF}."${t}" (like public."${t}" including all)`);
    }
    // The first visit fills the reference copy from the database as it was seeded.
    const ready = await client.query(`select to_regclass('${REF}.__ready') is not null as ok`);
    const bootstrapped = ready.rows[0]?.ok
      ? (await client.query(`select count(*)::int n from ${REF}.__ready`)).rows[0].n > 0
      : false;
    if (!bootstrapped) {
      for (const t of tables) {
        if (VOLATILE.has(t)) continue;
        await client.query(`insert into ${REF}."${t}" select * from public."${t}"`);
      }
      await client.query(`create table if not exists ${REF}.__ready (ok boolean)`);
      await client.query(`insert into ${REF}.__ready values (true)`);
    }

    await client.query("set local session_replication_role = replica");
    await client.query(`truncate ${tables.map((t) => `public."${t}"`).join(", ")} cascade`);
    for (const t of tables) {
      if (VOLATILE.has(t)) continue;
      await client.query(`insert into public."${t}" select * from ${REF}."${t}"`);
    }
    await client.query("commit");
    return { tables: tables.length, ms: Date.now() - started };
  } catch (err) {
    await client.query("rollback").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
