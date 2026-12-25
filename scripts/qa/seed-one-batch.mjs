import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const branch=(await db.query(`select id from branches where not is_test order by code limit 1`)).rows[0].id;
const prod=(await db.query(`select id, name_ar from products where sku like 'PH-%' order by sku limit 1`)).rows[0];
await db.query(`insert into batches (product_id, branch_id, batch_no, expiry_date, qty_on_hand, cost, supplier, opening_stock)
  values ($1,$2,'QA-NEAR',(now() at time zone 'Africa/Cairo')::date + 10, 25, 5, 'QA', true)
  on conflict do nothing`, [prod.id, branch]);
console.log(JSON.stringify({product:prod.name_ar}));
await db.end();
