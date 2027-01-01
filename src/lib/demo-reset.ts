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

    const edgeRows = (
      await client.query<{ child: string; parent: string }>(
        `select cl.relname as child, pl.relname as parent
           from pg_constraint c
           join pg_class cl on cl.oid = c.conrelid
           join pg_class pl on pl.oid = c.confrelid
           join pg_namespace cn on cn.oid = cl.relnamespace
           join pg_namespace pn on pn.oid = pl.relnamespace
          where c.contype = 'f' and cn.nspname = 'public' and pn.nspname = 'public'
            and c.conrelid <> c.confrelid`,
      )
    ).rows.map((r) => ({ child: r.child, parent: r.parent }));
    const edges = edgeRows;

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
      // One round trip for the whole reference copy: over a hosted database the trip costs more
      // than the copy, and a sign-in should not wait forty of them.
      const copy = tables
        .filter((t) => !VOLATILE.has(t))
        .map((t) => `insert into ${REF}."${t}" select * from public."${t}"`)
        .join(";\n");
      if (copy) await client.query(copy);
      await client.query(`create table if not exists ${REF}.__ready (ok boolean)`);
      await client.query(`insert into ${REF}.__ready values (true)`);
    }

    // The rows go back in an order the foreign keys accept, and in one statement: a table only
    // after the tables it points at, all of it inside this transaction.
    const restore = orderByDependencies(edges, tables)
      .filter((t) => !VOLATILE.has(t))
      .map((t) => `insert into public."${t}" select * from ${REF}."${t}"`)
      .join(";\n");
    await client.query(
      `truncate ${tables.map((t) => `public."${t}"`).join(", ")} cascade;\n${restore}`,
    );
    await client.query("commit");
    return { tables: tables.length, ms: Date.now() - started };
  } catch (err) {
    await client.query("rollback").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Parents before children, so restoring the reference copy never fights a foreign key. */
export function orderByDependencies(edges: { child: string; parent: string }[], tables: string[]): string[] {
  const remaining = new Set(tables);
  const out: string[] = [];
  while (remaining.size) {
    let progressed = false;
    for (const t of [...remaining]) {
      const waitingOn = edges.some((e) => e.child === t && e.parent !== t && remaining.has(e.parent));
      if (!waitingOn) {
        out.push(t);
        remaining.delete(t);
        progressed = true;
      }
    }
    if (!progressed) {
      out.push(...remaining);
      break;
    }
  }
  return out;
}
