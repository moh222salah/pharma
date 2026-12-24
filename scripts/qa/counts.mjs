import pg from "pg"; import fs from "node:fs";
const c=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await c.connect();
const r=await c.query(`select (select count(*)::int from products) products,(select count(*)::int from batches) batches,(select count(*)::int from product_prices) prices,(select count(*)::int from branches) branches`);
console.log(JSON.stringify(r.rows[0]));
await c.end();
