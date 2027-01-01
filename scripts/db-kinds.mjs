import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
// One organization owns every row this script touches; the schema defaults to it.
await db.query("select set_config('app.org_id', $1, false)",
  [process.env.PHARMA_ORG_ID || "11111111-1111-4111-8111-111111111111"]);
const k=await db.query(`select distinct kind from stock_movements order by 1`);
const c=await db.query(`select distinct supplier from batches order by 1 limit 10`);
const b=await db.query(`select count(*)::int n from batches`);
const p=await db.query(`select count(*)::int n from products where sku not like 'PH-%'`);
const u=await db.query(`select email, role from users order by email`);
console.log(JSON.stringify({kinds:k.rows.map(r=>r.kind), suppliers:c.rows.map(r=>r.supplier), batches:b.rows[0].n, nonRegistryProducts:p.rows[0].n, users:u.rows},null,1));
await db.end();
