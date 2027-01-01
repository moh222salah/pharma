/**
 * Restore a backup file from Settings into an EMPTY, migrated database.
 *
 *   DATABASE_URL=... npm run db:migrate
 *   DATABASE_URL=... node scripts/restore-backup.mjs pharma-backup-....jsonl.gz
 *
 * It refuses a database that already holds sales. Everything happens in one transaction.
 * Passwords are not in the file: every restored account needs a new one.
 */
import pg from "pg";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const file = process.argv[2];
if (!file || !process.env.DATABASE_URL) {
  console.error("usage: DATABASE_URL=... node scripts/restore-backup.mjs <file.jsonl.gz>");
  process.exit(2);
}
const [head, ...rest] = gunzipSync(readFileSync(file)).toString("utf8").split("\n").filter(Boolean);
const meta = JSON.parse(head);
if (meta.format !== "pharma-backup-1") throw new Error("not a pharma backup");

// Each row is kept as the text PostgreSQL wrote, so no number passes through a JavaScript float.
const rows = new Map(meta.tables.map((t) => [t, []]));
for (const line of rest) {
  const table = JSON.parse(line).t;
  rows.get(table).push(line.slice(line.indexOf(',"r":') + 5, -1));
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
// One organization owns every row this script touches; the schema defaults to it.
await client.query("set role pharma_app");
await client.query("select set_config('app.org_id', $1, false)",
  [process.env.PHARMA_ORG_ID || "11111111-1111-4111-8111-111111111111"]);
try {
  await client.query("begin");
  if ((await client.query("select 1 from sales limit 1")).rowCount) throw new Error("this database already has sales: restore only into an empty one");

  const links = (await client.query(
    `select conrelid::regclass::text as child, confrelid::regclass::text as parent
       from pg_constraint where contype = 'f' and conrelid <> confrelid and connamespace = 'public'::regnamespace`,
  )).rows;
  const order = [];
  const seen = new Set();
  const visit = (t) => {
    if (seen.has(t)) return;
    seen.add(t);
    for (const l of links) if (l.child === t && rows.has(l.parent)) visit(l.parent);
    order.push(t);
  };
  meta.tables.forEach(visit);

  await client.query(`truncate ${meta.tables.map((t) => `"${t}"`).join(", ")} cascade`);
  for (const table of order) {
    const list = rows.get(table);
    if (!list.length) continue;
    const extra = table === "users" ? { password_hash: "reset-required" } : null;
    const json = extra ? list.map((r) => JSON.stringify({ ...JSON.parse(r), ...extra })) : list;
    // One statement per table: rows that point at rows of the same table are checked at its end.
    await client.query(`insert into "${table}" select * from json_populate_recordset(null::"${table}", $1::json)`, [`[${json.join(",")}]`]);
  }

  const serials = (await client.query(
    `select table_name as t, column_name as c, pg_get_serial_sequence(quote_ident(table_name), column_name) as s
       from information_schema.columns where table_schema = 'public'`,
  )).rows.filter((r) => r.s && rows.has(r.t));
  for (const { t, c, s } of serials) await client.query(`select setval($1, coalesce((select max("${c}") from "${t}"), 0) + 1, false)`, [s]);

  await client.query("commit");
  console.log(`restored ${meta.tables.length} tables, ${rest.length} rows (backup of ${meta.created_at})`);
} catch (err) {
  await client.query("rollback");
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
