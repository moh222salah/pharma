import { demoPool } from "./db";

/**
 * A demonstration account starts every visit from the same state: the same shelf, the same week of
 * trading, the same conversations. Two schemas hold that state and trade places: one is what the
 * session reads, the other is the reference copy it is swapped with. A reset is three renames in one
 * transaction, so it costs milliseconds and no reader ever sees a half-restored system.
 */
const REF = "demo_ref";
const OLD = "demo_old";
/** One reset at a time, even when two visitors sign in together. */
const LOCK = 918273;

export async function resetDemoDatabase(): Promise<{ ms: number; swapped: boolean }> {
  const started = Date.now();
  const client = await demoPool().connect();
  try {
    await client.query("begin");
    await client.query(`select pg_advisory_xact_lock(${LOCK})`);

    // The marker lives outside the two schemas that trade places, so it survives the swap.
    await client.query(`create schema if not exists demo_meta`);
    await client.query(`create table if not exists demo_meta.state (ready boolean not null)`);
    const ready = await client.query<{ ok: boolean }>(
      `select coalesce((select bool_or(ready) from demo_meta.state), false) as ok`,
    );
    if (!ready.rows[0]?.ok) {
      // First ever reset: build the reference copy from the database as it was seeded.
      const tables = (
        await client.query<{ tablename: string }>(
          `select tablename from pg_tables where schemaname = 'public' order by tablename`,
        )
      ).rows.map((r) => r.tablename);
      if (!tables.length) throw new Error("demo database has no tables to reset");
      const edges = (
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
      ).rows;
      await client.query(`drop schema if exists ${REF} cascade`);
      await client.query(`create schema ${REF}`);
      await client.query(
        tables.map((t) => `create table ${REF}."${t}" (like public."${t}" including all)`).join(";\n"),
      );
      const copy = orderByDependencies(edges, tables)
        .map((t) => `insert into ${REF}."${t}" select * from public."${t}"`)
        .join(";\n");
      await client.query(copy);
      await client.query(`insert into demo_meta.state values (true)`);
    }

    await client.query(`alter schema public rename to ${OLD}`);
    await client.query(`alter schema ${REF} rename to public`);
    await client.query(`alter schema ${OLD} rename to ${REF}`);
    await client.query("commit");
    return { ms: Date.now() - started, swapped: true };
  } catch (err) {
    await client.query("rollback").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Parents before children, so building the reference copy never fights a foreign key. */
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
