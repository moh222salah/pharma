import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const r=await db.query(`select id,sku,name_ar,pack_size from products where sku like 'PH-%' and name_ar ~ '\\s\\d+\\s*$'`);
for (const row of r.rows){
  const packNum=(row.pack_size??"").match(/\d+/)?.[0];
  const next = packNum ? row.name_ar.replace(new RegExp(`\\s+${packNum}\\s*$`),"") : row.name_ar;
  if (next !== row.name_ar) await db.query(`update products set name_ar=$2 where id=$1`,[row.id,next]);
  console.log(JSON.stringify({sku:row.sku,before:row.name_ar,after:next,pack:row.pack_size}));
}
await db.end();
