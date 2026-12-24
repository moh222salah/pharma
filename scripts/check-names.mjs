import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const r=await db.query(`select sku,name_ar,name_raw from products where name_ar ~* 'erastapex|cov-?ersyl|nor-?mordac|nevilob|mavilor|del.?tiazem' or name_raw ~* 'erastapex|cov-ersyl|nor-mordac' limit 10`);
console.log(JSON.stringify(r.rows,null,1));
const left=await db.query(`select sku,name_ar from products where sku like 'PH-%' and (name_ar ~ '\\.\\s*(mg|ml|gm|tab|caps)' or name_ar ~ '&amp;' or name_ar ~ '  ') limit 8`);
console.log("REMAINING", JSON.stringify(left.rows));
await db.end();
