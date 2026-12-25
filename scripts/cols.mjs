import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const c=await db.query(`select column_name from information_schema.columns where table_name='users' order by ordinal_position`);
console.log(c.rows.map(r=>r.column_name).join(","));
await db.end();
