import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const r=await db.query(`select sku,name_ar,name_en from products where sku like 'PH-%' limit 6`);
const latin=await db.query(`select count(*)::int n from products where sku like 'PH-%' and name_ar !~ '[\\u0600-\\u06FF]'`);
const same=await db.query(`select count(*)::int n from products where sku like 'PH-%' and name_ar = name_en`);
console.log(JSON.stringify({sample:r.rows, latinAr:latin.rows[0].n, same:same.rows[0].n}));
await db.end();
