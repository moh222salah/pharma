import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
for (const t of ["branches","settings"]) {
  const cols=await db.query(`select column_name,table_name from information_schema.columns where table_name=$1 and data_type in ('text','character varying')`,[t]);
  for (const c of cols.rows) {
    try{ const r=await db.query(`select id::text, ${c.column_name} v from ${t} where ${c.column_name} ilike '%عرض%' limit 2`);
      if(r.rowCount) console.log(t+"."+c.column_name, JSON.stringify(r.rows)); }catch{}
  }
}
await db.end();
