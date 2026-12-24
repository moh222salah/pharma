import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const r=await db.query(`update settings set value=$1::jsonb where key='receipt' returning key,value`,
 [JSON.stringify({header_ar:"",header_en:"",footer_ar:"الأسعار بالجنيه المصري",footer_en:"Prices in EGP"})]);
console.log(JSON.stringify(r.rows));
await db.end();
