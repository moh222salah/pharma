import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const c=await db.query(`select id from customers where name like 'اختبار%'`);
for (const [i,r] of c.rows.entries()) {
  await db.query(`insert into points_ledger (customer_id, delta, reason, balance_after, idempotency_key)
    values ($1, 120, 'qa-seed', 120, $2) on conflict (idempotency_key) do nothing`, [r.id, `qa-seed2-${i}-${Date.now()}`]);
}
console.log(JSON.stringify({customers:c.rowCount}));
await db.end();
