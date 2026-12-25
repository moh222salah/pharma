import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const b=await db.query(`select count(*)::int n, count(*) filter (where opening_stock) opening from batches`);
const m=await db.query(`select count(*)::int n from stock_movements`);
const idx=await db.query(`select indexname from pg_indexes where tablename='batches'`);
console.log(JSON.stringify({batches:b.rows[0], movements:m.rows[0].n, indexes:idx.rows.map(r=>r.indexname)}));
await db.end();
