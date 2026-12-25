import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
await db.query(fs.readFileSync("db/migrations/023_opening_stock.sql","utf8"));
const c=await db.query(`select is_nullable from information_schema.columns where table_name='batches' and column_name='expiry_date'`);
console.log(JSON.stringify(c.rows));
await db.end();
