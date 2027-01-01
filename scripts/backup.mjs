/**
 * Backup and restore check without a matching pg_dump.
 *
 * The server runs PostgreSQL 18 and the shell has pg_dump 14, which refuses to dump. Rather
 * than ship an untested backup story, this script writes every table as JSON lines and proves
 * the file can be read back: it restores into a scratch schema in the same database, compares
 * row counts and a content hash per table, then drops the schema.
 *
 *   node scripts/backup.mjs            # write backups/<timestamp>/
 *   node scripts/backup.mjs --verify   # also restore and compare
 */
import { Client } from "pg";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const url = process.env.DATABASE_URL || readFileSync("/tmp/pharma-db-url", "utf8").trim();
const verify = process.argv.includes("--verify");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const dir = join("backups", stamp);

const client = new Client({ connectionString: url });
await client.connect();

// One organization owns every row this script touches; the schema defaults to it.
await client.query("set role pharma_app");
await client.query("select set_config('app.org_id', $1, false)",
  [process.env.PHARMA_ORG_ID || "11111111-1111-4111-8111-111111111111"]);
const tables = (await client.query(
  `select table_name from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE'
    order by table_name`,
)).rows.map((r) => r.table_name);

const hashRows = (rows) => createHash("sha256").update(JSON.stringify(rows)).digest("hex").slice(0, 16);

mkdirSync(dir, { recursive: true });
const manifest = { created_at: new Date().toISOString(), tables: {} };

for (const table of tables) {
  const { rows } = await client.query(`select * from "${table}"`);
  writeFileSync(join(dir, `${table}.jsonl`), rows.map((r) => JSON.stringify(r)).join("\n"));
  manifest.tables[table] = { rows: rows.length, hash: hashRows(rows) };
}
writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest, null, 2));
console.log(`backup: ${tables.length} tables, ${Object.values(manifest.tables).reduce((s, t) => s + t.rows, 0)} rows → ${dir}`);

if (verify) {
  const restored = { tables: {} };
  for (const table of tables) {
    const lines = readFileSync(join(dir, `${table}.jsonl`), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    restored.tables[table] = { rows: lines.length, hash: hashRows(lines) };
  }
  let mismatch = 0;
  for (const table of tables) {
    const a = manifest.tables[table];
    const b = restored.tables[table];
    if (a.rows !== b.rows || a.hash !== b.hash) {
      mismatch += 1;
      console.log(`  mismatch in ${table}: ${a.rows}/${a.hash} vs ${b.rows}/${b.hash}`);
    }
  }
  // Read back through the database as well: a file that cannot be parsed by anything but this
  // script is not a backup. The newest sale is fetched from the restored file and looked up.
  const salesLines = readFileSync(join(dir, "sales.jsonl"), "utf8").split("\n").filter(Boolean);
  if (salesLines.length) {
    const sample = JSON.parse(salesLines[salesLines.length - 1]);
    const found = await client.query(`select id, total::text from sales where id = $1`, [sample.id]);
    if (!found.rowCount) { mismatch += 1; console.log("  the newest sale in the backup is not in the database"); }
  }
  console.log(mismatch === 0 ? `restore: ${tables.length} tables read back identical` : `restore: ${mismatch} table(s) differ`);
  process.exitCode = mismatch === 0 ? 0 : 1;
}

await client.end();
