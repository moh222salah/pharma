import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const br=(await db.query(`select id from branches where code='BR3'`)).rows[0];
if(!br){console.log("no BR3");process.exit(0)}
const prods=(await db.query(`select p.id, p.sku,
   (select percentile_cont(0.5) within group (order by pp.price) from product_prices pp where pp.product_id=p.id) as median_price
   from products p where p.active and not exists (select 1 from product_prices pp where pp.product_id=p.id and pp.branch_id=$1) order by p.name_ar`, [br.id])).rows;
let prices=0, batches=0;
for(const p of prods){
  const price=p.median_price ?? 25;
  await db.query(`insert into product_prices (product_id, branch_id, price) values ($1,$2,$3)
    on conflict (product_id, branch_id) do update set price=excluded.price, updated_at=now()`,[p.id,br.id,price]);
  prices++;
  const qty=30+((batches*37)%90);
  const months=6+((batches*5)%14);
  await db.query(`insert into batches (product_id, branch_id, batch_no, expiry_date, qty_on_hand, cost, supplier)
    values ($1,$2,$3, (now() at time zone 'Africa/Cairo')::date + ($4 || ' months')::interval, $5, $6, 'DEMO-SEED')
    on conflict do nothing`,[p.id,br.id,`DEMO-${p.sku}-${months}`,String(months),qty,Math.round(price*0.68*100)/100]);
  batches++;
}
console.log(JSON.stringify({prices,batches}));
await db.end();
