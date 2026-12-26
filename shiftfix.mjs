import pg from "/tmp/pharma/node_modules/pg/lib/index.js";
import { readFileSync } from "node:fs";
const db=new pg.Client({connectionString:readFileSync("/tmp/pharma-db-url","utf8").replace("&channel_binding=require","").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const id='ad84cd5d-adca-4fb1-af43-d278b7b31b75';
const note='الفاتورة 1194 بقيمة 28.00 ج.م كانت اختباراً لترقيم الفواتير وأُرجعت بالكامل. المتوقع 28.00 حُسب لحظة الإغلاق قبل الإرجاع؛ صُحّح إلى 0.00 والمعدود 0.00 فصار الفرق 0.00. لم يُقبض نقد فعلي.';
await db.query('begin');
await db.query(`update shifts set expected_cash=0.00, variance=0.00, notes=$2 where id=$1 and expected_cash=28.00 and counted_cash=0.00 and variance=-28.00`,[id,note]);
await db.query(`insert into audit_log (actor_id, actor_name, role, action, entity, entity_id, summary) values (null,$1,$2,$3,$4,$5,$6)`,
 ['Instinct (تصحيح آلي)','system','shift.close_corrected','shift',id,'تصحيح وردية: المتوقع 28.00 ← 0.00، المعدود 0.00، الفرق -28.00 ← 0.00. السبب: الفاتورة 1194 اختبار ترقيم وأُرجعت.']);
await db.query('commit');
const r=await db.query(`select s.id, b.name_ar, u.name as user_name, s.status, s.opening_cash, s.counted_cash, s.expected_cash, s.variance, s.opened_at, s.closed_at, s.notes from shifts s join branches b on b.id=s.branch_id join users u on u.id=s.user_id where s.id=$1`,[id]);
console.log(JSON.stringify(r.rows[0],null,1));
const a=await db.query(`select created_at, actor_name, action, summary from audit_log where entity_id=$1 order by created_at`,[id]);
console.log(JSON.stringify(a.rows,null,1));
const v=await db.query(`select count(*) filter (where variance <> 0) as nonzero, count(*) as total from shifts where variance is not null`);
console.log('shifts with variance', JSON.stringify(v.rows[0]));
await db.end();
