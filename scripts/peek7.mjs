import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const c=await db.query(`select column_name,is_nullable,data_type from information_schema.columns where table_name='batches' order by ordinal_position`);
console.log(JSON.stringify(c.rows));
await db.end();
