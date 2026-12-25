import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
await db.query(fs.readFileSync("db/migrations/022_sale_line_batches.sql","utf8"));
// backfill the lines already sold: one allocation each, at the batch the line named
const r=await db.query(`insert into sale_line_batches (sale_line_id, batch_id, quantity, unit_cost)
  select sl.id, sl.batch_id, sl.qty, b.cost from sale_lines sl join batches b on b.id = sl.batch_id
  where sl.batch_id is not null
  on conflict (sale_line_id, batch_id) do nothing`);
console.log(JSON.stringify({backfilled:r.rowCount}));
await db.end();
