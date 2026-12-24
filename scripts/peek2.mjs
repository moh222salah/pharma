import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const r=await db.query(`select sku,name_ar from products where sku like 'PH-%' and (name_ar ~ '\\.\\s*(mg|ml|gm|tab|caps|iu|%)' or name_ar ~ '\\.\\d' or name_ar ~ '&amp;' or name_ar ~ '[a-z]-[a-z]') order by sku`);
console.log("COUNT", r.rowCount);
console.log(JSON.stringify(r.rows.slice(0,25)));
const c=await db.query(`select column_name from information_schema.columns where table_name='products' order by ordinal_position`);
console.log("COLS", c.rows.map(x=>x.column_name).join(","));
await db.end();
