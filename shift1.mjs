import pg from "/tmp/pharma/node_modules/pg/lib/index.js";
import { readFileSync } from "node:fs";
const db=new pg.Client({connectionString:readFileSync("/tmp/pharma-db-url","utf8").replace("&channel_binding=require","").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const cols=await db.query(`select column_name,data_type from information_schema.columns where table_name='shifts' order by ordinal_position`);
console.log(cols.rows.map(r=>r.column_name+':'+r.data_type).join(', '));
const sh=await db.query(`select s.*, b.name_ar from shifts s left join branches b on b.id=s.branch_id order by s.opened_at desc limit 8`);
console.log(JSON.stringify(sh.rows,null,1));
await db.end();
