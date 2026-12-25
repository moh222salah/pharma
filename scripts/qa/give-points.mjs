import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const c=await db.query(`select id, name from customers where name like 'اختبار%' order by created_at desc limit 1`);
if(!c.rows.length){ console.log("none"); await db.end(); process.exit(0); }
await db.query(`insert into points_ledger (customer_id, delta, reason, balance_after, idempotency_key)
  values ($1, 120, 'qa-seed', 120, $2) on conflict (idempotency_key) do nothing`, [c.rows[0].id, `qa-seed-${Date.now()}`]);
console.log(JSON.stringify(c.rows[0]));
await db.end();
