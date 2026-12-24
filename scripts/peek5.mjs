import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const r=await db.query(`select sku,name_ar,name_en from products where sku like 'PH-%' and name_ar_source='needs_ar_name'`);
console.log(JSON.stringify(r.rows,null,1));
const d=await db.query(`select name_ar,name_en from products where sku like 'PH-%' and name_ar_source='derived' and name_ar ~ '^[A-Za-z]' limit 5`);
console.log("LATIN_DERIVED", JSON.stringify(d.rows));
await db.end();
