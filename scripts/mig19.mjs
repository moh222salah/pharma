import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
await db.query(fs.readFileSync("db/migrations/019_receipt_number.sql","utf8"));
const r=await db.query(`select branch_id, receipt_seq from branch_counters`);
const s=await db.query(`select receipt_no, branch_id from sales order by created_at desc limit 3`);
console.log(JSON.stringify({counters:r.rows, latest:s.rows}));
await db.end();
