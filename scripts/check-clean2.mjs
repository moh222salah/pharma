import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const r=await db.query(`select
  (select count(*)::int from sales) sales,
  (select count(*)::int from returns) returns,
  (select count(*)::int from points_ledger) ledger,
  (select count(*)::int from customers) customers,
  (select count(*)::int from branch_counters) counters,
  (select coalesce(sum(receipt_seq),0)::int from branch_counters) seq_total,
  (select count(*)::int from shifts where status='open') open_shifts,
  (select count(*)::int from products) products,
  (select count(*)::int from batches where qty_on_hand>0) batches_in_stock`);
console.log(JSON.stringify(r.rows[0]));
await db.end();
