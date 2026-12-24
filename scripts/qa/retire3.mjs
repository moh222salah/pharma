import { chromium } from "playwright";
import pg from "pg"; import fs from "node:fs";
const B="http://localhost:3100", OWN=process.env.P0_OWNER_PASS;
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const rows=(await db.query(`select s.id, s.serial_no, s.total::text from sales s
  where s.total=68.00 and s.status='completed' and s.created_at > now() - interval '4 hours' order by s.created_at`)).rows;
console.log("to retire:", rows.map(r=>r.serial_no).join(","));
const b=await chromium.launch(); const c=await b.newContext(); const p=await c.newPage();
await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p.getByLabel("كلمة المرور").fill(OWN);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});
for(const s of rows){
  const lines=(await db.query(`select id, qty from sale_lines where sale_id=$1`,[s.id])).rows;
  const r=await p.request.post(`${B}/api/returns`,{data:{client_id:`qa-shift-${Date.now()}`, sale_id:s.id,
    reason:"فاتورة اختبار من مراجعة الجودة (تقفيل وردية) — أُرجعت وأُعيدت للمخزون",
    lines:lines.map(l=>({sale_line_id:l.id, qty:l.qty}))}});
  console.log(s.serial_no, "lines", lines.length, "->", r.status(), (await r.text()).slice(0,100));
}
await db.end(); await b.close();
