import pg from "pg";
import fs from "node:fs";
const c=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await c.connect();
const cols=await c.query(`select table_name, column_name, data_type, is_nullable, column_default
  from information_schema.columns where table_schema='public' and table_name in ('products','branches','batches','product_prices')
  order by table_name, ordinal_position`);
const prods=await c.query(`select p.sku,p.barcode,p.name_ar,p.name_en,p.form,p.unit,p.tax_rate::text,p.min_stock,p.category,p.active,
  (select json_object_agg(b2.name_ar, pp.price::text) from product_prices pp join branches b2 on b2.id=pp.branch_id where pp.product_id=p.id) as prices,
  (select json_agg(json_build_object('branch',b3.name_ar,'batch',b.batch_no,'expiry',to_char(b.expiry_date,'YYYY-MM-DD'),'qty',b.qty_on_hand,'cost',coalesce(b.cost::text,'')))
     from batches b join branches b3 on b3.id=b.branch_id where b.product_id=p.id and b.qty_on_hand>0) as batches
  from products p where p.active order by p.name_ar limit 2`);
const brs=await c.query(`select name_ar,name_en,code,is_test from branches order by name_ar`);
console.log(JSON.stringify({cols:cols.rows,prods:prods.rows,branches:brs.rows},null,1));
await c.end();
