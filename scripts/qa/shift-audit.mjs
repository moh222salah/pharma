import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const SH="33f1da2d-0f94-4261-9ddb-0d08a43be42d";
console.log("== SHIFT");
console.log(JSON.stringify((await db.query(`select sh.id, sh.status, sh.opened_at, sh.closed_at, sh.opening_cash::text, sh.counted_cash::text, sh.expected_cash::text, sh.variance::text, sh.notes, sh.voided_at, sh.void_reason, u.email, u.name, b.code, b.is_test
  from shifts sh join users u on u.id=sh.user_id join branches b on b.id=sh.branch_id where sh.id=$1`,[SH])).rows[0],null,1));
console.log("== SALES IN SHIFT");
for(const r of (await db.query(`select s.id, s.serial_no, s.created_at, s.total::text, s.status, s.created_offline, u.email, s.created_at < '2026-12-24' as before_today
  from sales s left join users u on u.id=s.cashier_id where s.shift_id=$1 order by s.created_at`,[SH])).rows) console.log(JSON.stringify(r));
console.log("== PAYMENTS OF THOSE SALES");
for(const r of (await db.query(`select s.serial_no, sp.method, sp.amount::text from sale_payments sp join sales s on s.id=sp.sale_id where s.shift_id=$1 order by s.serial_no`,[SH])).rows) console.log(JSON.stringify(r));
console.log("== AUDIT around the close");
for(const r of (await db.query(`select a.* from audit_log a where a.action like 'shift.%' order by a.created_at desc limit 6`)).rows) console.log(JSON.stringify(r));
console.log("== CASH MOVEMENTS in shift");
for(const r of (await db.query(`select kind, amount::text, reason, created_at from cash_movements where shift_id=$1 order by created_at`,[SH])).rows) console.log(JSON.stringify(r));
await db.end();
