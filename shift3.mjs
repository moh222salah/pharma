import pg from "/tmp/pharma/node_modules/pg/lib/index.js";
import { readFileSync } from "node:fs";
const db=new pg.Client({connectionString:readFileSync("/tmp/pharma-db-url","utf8").replace("&channel_binding=require","").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const s=await db.query(`select id, serial_no, total, paid_total, status, created_at, shift_id, cashier_id, on_credit, notes from sales where created_at >= '2026-12-26T08:00:00Z' and created_at <= '2026-12-26T08:30:00Z' order by created_at`);
console.log(JSON.stringify(s.rows,null,1));
const a=await db.query(`select created_at, actor_name, role, action, entity, entity_id, summary from audit_log where created_at >= '2026-12-26T08:00:00Z' and created_at <= '2026-12-26T08:30:00Z' order by created_at`);
console.log('AUDIT', JSON.stringify(a.rows,null,1));
await db.end();
