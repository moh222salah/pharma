import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
try { await db.query(fs.readFileSync("db/migrations/021_loyalty.sql","utf8")); console.log("migrated"); }
catch(e){ console.log("ERR", String(e).slice(0,300)); }
const t=await db.query(`select table_name from information_schema.tables where table_name in ('points_ledger','loyalty_settings','customer_prescriptions')`);
console.log(JSON.stringify(t.rows));
await db.end();
