import pg from "pg";
import fs from "node:fs";
const db = new pg.Client({ connectionString: fs.readFileSync("/tmp/pharma-db-url","utf8").trim(), ssl:{rejectUnauthorized:false} });
await db.connect();
// One organization owns every row this script touches; the schema defaults to it.
await db.query("select set_config('app.org_id', $1, false)",
  [process.env.PHARMA_ORG_ID || "11111111-1111-4111-8111-111111111111"]);
const items = JSON.parse(fs.readFileSync("data/catalogue-prices-2026-12-24.json","utf8"));
const src = items.map((it,i)=>({sku:`PH-${String(i+1).padStart(6,"0")}`, price: it.price})).filter(x=>x.price>0);
const r1 = await db.query(`
 with src as (select * from jsonb_to_recordset($1::jsonb) as x(sku text, price numeric)),
 b as (select id from branches where not is_test)
 insert into product_prices(product_id, branch_id, price)
 select p.id, b.id, s.price from src s join products p on p.sku=s.sku cross join b
 on conflict (product_id, branch_id) do update set price=excluded.price, updated_at=now()`, [JSON.stringify(src)]);
const r2 = await db.query(`
 with src as (select * from jsonb_to_recordset($1::jsonb) as x(sku text, price numeric)),
 b as (select id from branches where not is_test)
 insert into batches(product_id, branch_id, batch_no, expiry_date, qty_on_hand, cost, supplier)
 select p.id, b.id, 'CAT-'||p.sku, ((now() at time zone 'Africa/Cairo')::date + interval '14 months')::date, 60, round(s.price*0.72,2), 'CATALOGUE-SEED'
 from src s join products p on p.sku=s.sku cross join b
 on conflict do nothing`, [JSON.stringify(src)]);
const chk = await db.query(`select b.code, count(distinct pp.product_id) prices, count(distinct bt.product_id) batches
 from branches b left join product_prices pp on pp.branch_id=b.id and pp.product_id in (select id from products where sku like 'PH-%')
 left join batches bt on bt.branch_id=b.id and bt.product_id in (select id from products where sku like 'PH-%')
 where not b.is_test group by b.code order by b.code`);
console.log(JSON.stringify({prices:r1.rowCount, batches:r2.rowCount, chk:chk.rows}));
await db.end();
