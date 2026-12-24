import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const r=await db.query(`select sku,name_ar,name_en from products where sku like 'PH-%' and (name_ar ~ '\\.' or name_ar ~ '[a-z]-[a-z]') order by sku limit 22`);
console.log(JSON.stringify(r.rows,null,0));
await db.end();
