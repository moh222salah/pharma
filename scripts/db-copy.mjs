import { spawnSync } from "node:child_process";
import pg from "pg";

// one-off copy of the live database into TARGET_DATABASE_URL; the source is only read
const from = process.env.DATABASE_URL;
const to = process.env.TARGET_DATABASE_URL;
if (!from || !to) throw new Error("DATABASE_URL and TARGET_DATABASE_URL are both required");

const where = (url) => new URL(url).hostname + new URL(url).pathname;
if (where(from) === where(to)) throw new Error("source and target are the same database");
if (!process.env.COPY_ANY_HOST && !new URL(to).hostname.includes("eu-central-1")) {
  throw new Error("target is not the Frankfurt database");
}

const migrate = spawnSync("node", ["scripts/migrate.mjs"], {
  env: { ...process.env, DATABASE_URL: to },
  stdio: "inherit",
});
if (migrate.status !== 0) throw new Error("migrations failed on the target");

const open = async (url) => {
  const client = new pg.Client({ connectionString: url, ssl: url.includes("neon.tech") ? { rejectUnauthorized: false } : undefined });
  await client.connect();
  return client;
};
const source = await open(from);
const target = await open(to);
const id = (name) => `"${name.replaceAll('"', '""')}"`;

const tablesOf = async (db) =>
  (await db.query("select tablename from pg_tables where schemaname = 'public' order by 1")).rows.map((r) => r.tablename);
const columnsOf = async (db, table) =>
  (await db.query(
    `select column_name, is_generated from information_schema.columns
     where table_schema = 'public' and table_name = $1 order by ordinal_position`,
    [table],
  )).rows;

await source.query("begin isolation level repeatable read read only");
await target.query("begin");
await source.query("set local timezone = 'UTC'");
await target.query("set local timezone = 'UTC'");

const tables = await tablesOf(source);
const targetTables = await tablesOf(target);
const missing = tables.filter((t) => !targetTables.includes(t));
if (missing.length) throw new Error(`tables missing on the target: ${missing.join(", ")}`);

const keys = (await target.query(
  `select conrelid::regclass::text as tbl, quote_ident(conname) as name, pg_get_constraintdef(oid) as def
   from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace`,
)).rows;
for (const k of keys) await target.query(`alter table ${k.tbl} drop constraint ${k.name}`);
for (const t of targetTables) await target.query(`alter table ${id(t)} disable trigger user`);
await target.query(`truncate table ${targetTables.map(id).join(", ")}`);

const extras = new Map();
for (const table of tables) {
  const cols = await columnsOf(source, table);
  const theirs = (await columnsOf(target, table)).map((c) => c.column_name);
  const lost = cols.filter((c) => !theirs.includes(c.column_name)).map((c) => c.column_name);
  if (lost.length) throw new Error(`${table}: columns missing on the target: ${lost.join(", ")}`);
  extras.set(table, theirs.filter((c) => !cols.some((s) => s.column_name === c)));

  const list = cols.filter((c) => c.is_generated === "NEVER").map((c) => id(c.column_name)).join(", ");
  const rows = (await source.query(`select to_jsonb(x)::text as r from ${id(table)} x`)).rows.map((r) => r.r);
  for (let i = 0; i < rows.length; i += 500) {
    await target.query(
      `insert into ${id(table)} (${list}) overriding system value
       select ${list} from json_populate_recordset(null::public.${id(table)}, $1::json)`,
      [`[${rows.slice(i, i + 500).join(",")}]`],
    );
  }
}

for (const t of targetTables) await target.query(`alter table ${id(t)} enable trigger user`);
for (const k of keys) await target.query(`alter table ${k.tbl} add constraint ${k.name} ${k.def}`);

const sequences = (await source.query("select sequencename as s from pg_sequences where schemaname = 'public'")).rows;
for (const { s } of sequences) {
  const { last_value, is_called } = (await source.query(`select last_value, is_called from ${id(s)}`)).rows[0];
  await target.query("select setval($1::regclass, $2, $3)", [id(s), last_value, is_called]);
}

const digest = async (db, table) =>
  (await db.query(
    `select count(*)::int as n, md5(coalesce(string_agg(r, '|' order by r collate "C"), '')) as h
     from (select (to_jsonb(x) - $1::text[])::text as r from ${id(table)} x) q`,
    [extras.get(table)],
  )).rows[0];

let total = 0;
for (const table of tables) {
  const a = await digest(source, table);
  const b = await digest(target, table);
  if (a.n !== b.n || a.h !== b.h) throw new Error(`${table}: copy does not match (${a.n} vs ${b.n})`);
  total += a.n;
  console.log(`ok ${table} ${a.n}`);
}

await target.query("commit");
await source.query("commit");
await source.end();
await target.end();
console.log(`COPY VERIFIED: ${tables.length} tables, ${total} rows, ${sequences.length} sequences at ${new Date().toISOString()}`);
