import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const client = new pg.Client({
  connectionString: url,
  ssl: url.includes("sslmode=require") || url.includes("neon.tech") ? { rejectUnauthorized: false } : undefined,
});

const dir = path.join(process.cwd(), "db", "migrations");

await client.connect();
await client.query(`create table if not exists schema_migrations (
  name text primary key, applied_at timestamptz not null default now()
)`);

const applied = new Set((await client.query("select name from schema_migrations")).rows.map((r) => r.name));
const files = (await readdir(dir)).filter((f) => f.endsWith(".sql") && !f.endsWith(".down.sql")).sort();
// The isolation migration was first numbered 044; a database that ran it then must not run it again.
if (applied.has("044_multi_tenant.sql")) applied.add("045_multi_tenant.sql");

for (const file of files) {
  if (applied.has(file)) {
    console.log(`skip ${file}`);
    continue;
  }
  const sql = await readFile(path.join(dir, file), "utf8");
  console.log(`apply ${file}`);
  await client.query("begin");
  try {
    await client.query(sql);
    await client.query("insert into schema_migrations (name) values ($1)", [file]);
    await client.query("commit");
  } catch (err) {
    await client.query("rollback");
    throw err;
  }
}

await client.end();
console.log("migrations done");
