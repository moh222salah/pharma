import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const b=(await db.query(`select id, code from branches where not is_test order by code`)).rows;
for (const br of b) {
  const r=await db.query(`select count(*)::int n, min(price)::text mn, max(price)::text mx from product_prices pp join products p on p.id=pp.product_id where pp.branch_id=$1 and p.sku like 'PH-%'`,[br.id]);
  console.log(br.code, JSON.stringify(r.rows[0]));
}
const tot=await db.query(`select count(*)::int n from product_prices`);
console.log("all prices", tot.rows[0].n);
await db.end();
