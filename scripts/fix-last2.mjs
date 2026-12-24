import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
// the one remaining row: a doubled brand written twice by the source, then a stray count
await db.query(`update products set name_ar='ون تو ثري 20 قرص لنزلات البرد', name_en='one two three syrup 120ml'
  where sku='PH-000384'`);
const r=await db.query(`select count(*)::int n from products where sku like 'PH-%' and name_ar ~ '\\s\\d+\\s*$'`);
console.log(JSON.stringify(r.rows[0]));
await db.end();
