import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
// One organization owns every row this script touches; the schema defaults to it.
await db.query("select set_config('app.org_id', $1, false)",
  [process.env.PHARMA_ORG_ID || "11111111-1111-4111-8111-111111111111"]);
const {rows}=await db.query(`select barcode, sku, name_ar, name_en, pack_size from products where active and sku like 'PH-%' order by name_ar`);
const esc=(v)=>`"${String(v ?? "").replace(/"/g,'""')}"`;
const lines=["barcode,product,batch_no,quantity,cost,expiry"];
for (const r of rows) lines.push([esc(r.barcode ?? ""), esc(r.name_ar), esc(""), esc(""), esc(""), esc("")].join(","));
fs.writeFileSync("/downloads/pharma-opening-stock-template.csv", "\uFEFF"+lines.join("\r\n"));
console.log(JSON.stringify({rows:rows.length, file:"/downloads/pharma-opening-stock-template.csv", sample:lines[1]}));
await db.end();
