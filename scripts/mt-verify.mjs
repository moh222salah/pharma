/**
 * Row counts for the tenant migration, before and after.
 *
 *   DATABASE_URL=... node scripts/mt-verify.mjs --save /tmp/before.json
 *   ... apply 045_multi_tenant.sql ...
 *   DATABASE_URL=... node scripts/mt-verify.mjs --compare /tmp/before.json
 *
 * It counts every table that carries rows, per organization when the column exists, and it fails
 * loudly if any table lost a row or if any row was left without an organization.
 */
import pg from "pg";
import { readFileSync, writeFileSync } from "node:fs";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}
const args = process.argv.slice(2);
const save = args.includes("--save") ? args[args.indexOf("--save") + 1] : null;
const compare = args.includes("--compare") ? args[args.indexOf("--compare") + 1] : null;

const client = new pg.Client({ connectionString: url, ssl: url.includes("neon.tech") ? { rejectUnauthorized: false } : undefined });
await client.connect();

const tables = (await client.query(
  `select table_name from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`,
)).rows.map((r) => r.table_name);

const hasOrg = new Set((await client.query(
  `select table_name from information_schema.columns
    where table_schema = 'public' and column_name = 'org_id'`,
)).rows.map((r) => r.table_name));

const counts = {};
for (const t of tables) {
  const row = (await client.query(`select count(*)::int as n from "${t}"`)).rows[0];
  counts[t] = row.n;
}

const byOrg = {};
for (const t of tables) {
  if (!hasOrg.has(t)) continue;
  const rows = (await client.query(`select org_id::text as org, count(*)::int as n from "${t}" group by 1 order by 1`)).rows;
  byOrg[t] = rows;
}

const orphans = {};
for (const t of tables) {
  if (!hasOrg.has(t)) continue;
  orphans[t] = (await client.query(`select count(*)::int as n from "${t}" where org_id is null`)).rows[0].n;
}

const snapshot = { taken_at: new Date().toISOString(), counts, byOrg, orphans };

if (save) {
  writeFileSync(save, JSON.stringify(snapshot, null, 2));
  console.log(`saved ${Object.keys(counts).length} table counts to ${save}`);
}

let failed = 0;
if (compare) {
  const before = JSON.parse(readFileSync(compare, "utf8"));
  console.log("table".padEnd(26), "before".padStart(8), "after".padStart(8), "delta".padStart(8));
  for (const t of Object.keys(before.counts)) {
    const b = before.counts[t];
    const a = counts[t] ?? 0;
    const d = a - b;
    if (d !== 0) failed++;
    if (d !== 0 || b > 0) console.log(t.padEnd(26), String(b).padStart(8), String(a).padStart(8), String(d).padStart(8));
  }
  console.log(`\n${Object.keys(before.counts).length} tables compared, ${failed} changed`);
}

const lostOrgs = Object.entries(orphans).filter(([, n]) => n > 0);
if (lostOrgs.length) {
  console.error("\nrows without an organization:");
  for (const [t, n] of lostOrgs) console.error(`  ${t}: ${n}`);
}
const orgs = (await client.query(`select slug, name, id::text from organizations order by created_at`).catch(() => ({ rows: [] }))).rows;
console.log("\norganizations:");
for (const o of orgs) {
  const parts = [];
  for (const [t, rows] of Object.entries(byOrg)) {
    const hit = rows.find((r) => r.org === o.id);
    if (hit && hit.n > 0) parts.push(`${t}=${hit.n}`);
  }
  console.log(`  ${o.slug} (${o.id}): ${parts.slice(0, 6).join(" ") || "empty"}`);
}

await client.end();
process.exit(lostOrgs.length || (compare && failed) ? 1 : 0);
