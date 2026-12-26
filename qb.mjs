import pg from "/tmp/pharma/node_modules/pg/lib/index.js";
import { readFileSync } from "node:fs";
const db=new pg.Client({connectionString:readFileSync("/tmp/pharma-qa-url","utf8").replace("&channel_binding=require","").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const r=await db.query(`select sku, barcode, name_ar from products where barcode is not null and barcode <> '' limit 3`);
console.log(JSON.stringify(r.rows));
await db.end();
