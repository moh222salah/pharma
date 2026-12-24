import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const r=await db.query(`select conname, pg_get_constraintdef(oid) d from pg_constraint where conrelid='sale_payments'::regclass`);
console.log(JSON.stringify(r.rows,null,1));
await db.end();
