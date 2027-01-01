/**
 * Restore a JSON export into the QA database.
 *
 * `scripts/backup.mjs` writes one .jsonl per table plus a manifest. This puts those rows into
 * pharma_qa so frames can be taken without touching production, and prints a row count per table
 * against the manifest so a short table is visible instead of silently missing.
 *
 *   QA_DATABASE_URL=postgres://… node scripts/restore-qa.mjs [backup-dir]
 *
 * The target is emptied first: this is a copy, not a merge. It refuses to run if the target
 * connection string does not name the pharma_qa database.
 */
import { Client } from "pg";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] || join("backups", readdirSync("backups").sort().at(-1));
const url = process.env.QA_DATABASE_URL || readFileSync("/tmp/pharma-qa-url", "utf8").trim();
if (!/\/pharma_qa(\?|$)/.test(url)) {
  console.error("refusing: target is not the pharma_qa database");
  process.exit(1);
}
const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
const db = new Client({ connectionString: url });
await db.connect();

// One organization owns every row this script touches; the schema defaults to it.
await db.query("select set_config('app.org_id', $1, false)",
  [process.env.PHARMA_ORG_ID || "11111111-1111-4111-8111-111111111111"]);
// Insert order: children after parents, from the target's own foreign keys.
const fks = (await db.query(`
  select tc.table_name as child, ccu.table_name as parent
  from information_schema.table_constraints tc
  join information_schema.constraint_column_usage ccu on ccu.constraint_name = tc.constraint_name
  where tc.constraint_type = 'FOREIGN KEY' and tc.table_schema = 'public'
`)).rows;
const tables = Object.keys(manifest.tables);
const deps = new Map(tables.map((t) => [t, new Set(fks.filter((f) => f.child === t && f.parent !== t && manifest.tables[f.parent]).map((f) => f.parent))]));
const order = [];
while (order.length < tables.length) {
  const ready = tables.filter((t) => !order.includes(t) && [...deps.get(t)].every((p) => order.includes(p)));
  if (!ready.length) { order.push(...tables.filter((t) => !order.includes(t))); break; }
  order.push(...ready);
}

const cols = new Map();
for (const r of (await db.query(`select table_name, column_name, data_type, is_generated from information_schema.columns where table_schema='public'`)).rows) {
  if (r.is_generated === "ALWAYS") continue;
  if (!cols.has(r.table_name)) cols.set(r.table_name, []);
  cols.get(r.table_name).push({ name: r.column_name, json: r.data_type === "json" || r.data_type === "jsonb" });
}

await db.query("begin");
const report = [];
for (const table of order) {
  const path = join(dir, `${table}.jsonl`);
  const rows = existsSync(path) ? readFileSync(path, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
  await db.query(`delete from "${table}"`);
  const meta = cols.get(table) || [];
  if (rows.length) {
    const names = meta.map((c) => c.name);
    const jsonCols = new Set(meta.filter((c) => c.json).map((c) => c.name));
    const chunk = 200;
    for (let i = 0; i < rows.length; i += chunk) {
      const slice = rows.slice(i, i + chunk);
      const values = [];
      const tuples = slice.map((row) => `(${names.map((n) => { values.push(jsonCols.has(n) && row[n] !== null ? JSON.stringify(row[n]) : row[n]); return `$${values.length}`; }).join(",")})`);
      await db.query(`insert into "${table}" (${names.map((n) => `"${n}"`).join(",")}) values ${tuples.join(",")}`, values);
    }
  }
  report.push({ table, exported: manifest.tables[table].rows, restored: rows.length });
}
await db.query("commit");

let bad = 0;
for (const r of report.sort((a, b) => a.table.localeCompare(b.table))) {
  const { rows } = await db.query(`select count(*)::int n from "${r.table}"`);
  const ok = rows[0].n === r.exported && r.restored === r.exported;
  if (!ok) bad += 1;
  console.log(`${ok ? "ok  " : "DIFF"} ${r.table.padEnd(28)} export ${String(r.exported).padStart(6)}  restored ${String(r.restored).padStart(6)}  in-db ${String(rows[0].n).padStart(6)}`);
}
console.log(bad === 0 ? `restore: ${report.length} tables identical to the export` : `restore: ${bad} table(s) differ`);
process.exitCode = bad === 0 ? 0 : 1;
await db.end();
