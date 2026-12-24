import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const r=await db.query(`select serial_no, branch_id, created_at from sales order by created_at desc limit 5`);
console.log(JSON.stringify(r.rows));
const c=await db.query(`select column_name from information_schema.columns where table_name='sales' and column_name like '%serial%'`);
console.log(JSON.stringify(c.rows));
await db.end();
