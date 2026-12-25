import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
for (const t of ["customers","audit_log","loyalty_settings","points_ledger","customer_prescriptions"]) {
  const c=await db.query(`select column_name,data_type from information_schema.columns where table_name=$1 order by ordinal_position`,[t]);
  console.log(t, c.rows.length? c.rows.map(r=>`${r.column_name}:${r.data_type}`).join(", ") : "MISSING");
}
const exts=await db.query(`select extname from pg_extension`);
console.log("EXT", exts.rows.map(r=>r.extname).join(","));
await db.end();
