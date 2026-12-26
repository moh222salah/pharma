import pg from "/tmp/pharma/node_modules/pg/lib/index.js";
import { readFileSync } from "node:fs";
const db=new pg.Client({connectionString:readFileSync("/tmp/pharma-db-url","utf8").replace("&channel_binding=require","").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const t=await db.query(`select table_name from information_schema.tables where table_schema='public' and table_name in ('audit_log','audits','sales','invoices','shifts') order by 1`);
console.log(t.rows.map(r=>r.table_name));
const cols=await db.query(`select table_name,column_name from information_schema.columns where table_name in ('audit_log','sales') order by table_name,ordinal_position`);
const g={}; for(const r of cols.rows){(g[r.table_name]=g[r.table_name]||[]).push(r.column_name)}
console.log(JSON.stringify(g));
const s=await db.query(`select id, number, total, payment_method, status, created_at, shift_id from sales where created_at >= '2026-12-26T08:00:00Z' and created_at <= '2026-12-26T08:20:00Z' order by created_at`);
console.log(JSON.stringify(s.rows,null,1));
await db.end();
