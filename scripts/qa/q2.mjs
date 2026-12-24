import pg from "pg"; import fs from "node:fs";
const c=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await c.connect();
const sh=await c.query(`select sh.id, u.email, u.name, b.code, sh.status, sh.opened_at, sh.closed_at, sh.opening_cash::text, sh.counted_cash::text, sh.expected_cash::text, sh.variance::text, sh.voided_at
  from shifts sh join users u on u.id=sh.user_id join branches b on b.id=sh.branch_id order by sh.opened_at desc limit 6`);
console.log("SHIFTS"); for(const r of sh.rows) console.log(JSON.stringify(r));
const s=await c.query(`select s.id, s.serial_no, s.total::text, s.status, s.created_at, s.shift_id, u.email
  from sales s left join users u on u.id=s.cashier_id where s.created_at > now() - interval '3 hours' order by s.created_at desc limit 6`);
console.log("SALES"); for(const r of s.rows) console.log(JSON.stringify(r));
await c.end();
