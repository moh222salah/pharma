import { chromium } from "playwright";
import { assertTestBranch } from "./_guard.mjs";
import pg from "pg";
import fs from "node:fs";
const B="http://localhost:3100", CASH=process.env.P0_CASHIER_PASS;
await assertTestBranch(process.env.QA_USER ?? "qa.owner@pharma.local");
const out={}; const log=(k,v)=>{out[k]=v;console.log(k+": "+JSON.stringify(v));};
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:1440,height:900}});
const p=await c.newPage();
const errs=[]; p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,120));});
await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
await p.getByLabel("البريد الإلكتروني").fill("p0.cashier@pharma.local");
await p.getByLabel("كلمة المرور").fill(CASH);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});

// open a fresh shift at zero
await p.goto(`${B}/ar/pos`,{waitUntil:"networkidle"});
const openBtn=p.getByRole("button",{name:/فتح وردية/}).first();
if(await openBtn.count()){
  await p.locator('input[aria-label]').first().fill("0");
  await openBtn.click();
  await p.waitForTimeout(2000);
}
log("shiftOpened",!(await p.getByRole("button",{name:/فتح وردية/}).count()));

// one cash sale
await p.locator('[data-testid^="pos-product-"]').first().click();
await p.waitForTimeout(600);
const totalTxt=await p.locator('[data-testid="pos-total"]').innerText();
const sale=Number(totalTxt.replace(/[^\d.]/g,""))||0;
log("cartTotal",sale);
await p.locator('[data-testid="pos-pay-cash"]').first().click();
await p.waitForTimeout(400);
await p.locator('[data-testid="pos-complete"]:visible').first().click();
await p.waitForTimeout(3000);

const row=(await db.query(`select s.id, s.serial_no, s.total::text, s.shift_id, sh.opening_cash::text
  from sales s join shifts sh on sh.id=s.shift_id
  where s.cashier_id=(select id from users where email='p0.cashier@pharma.local')
  order by s.created_at desc limit 1`)).rows[0];
log("saleRow",row);

// close it with exactly what the drawer should hold, at phone width
await p.setViewportSize({width:390,height:844});
await p.goto(`${B}/ar/shifts`,{waitUntil:"networkidle"});
const counted=p.locator('[data-testid="shift-counted"]');
log("closePanel",await counted.count());
if(await counted.count()){
  await counted.fill(String(Number(row.total)));
  await p.locator('[data-testid="shift-close"]').click();
  await p.waitForTimeout(3000);
  const after=await p.locator("body").innerText();
  const flat=after.replace(/\s+/g," ");
  log("reportSnippet",flat.slice(0,340));
  const num=(label)=>{const m=flat.match(new RegExp(label+"[^\\d]{0,24}([\\d,]+\\.\\d\\d)"));return m?m[1]:null;};
  log("printed",{opening:num("النقدية الافتتاحية"),expected:num("المتوقع في الدرج"),counted:num("المعدود"),variance:num("الفرق")});
  await p.screenshot({path:"/downloads/shots/shift-closed-390.png",fullPage:true});
}
const closed=(await db.query(`select id, opening_cash::text, expected_cash::text, counted_cash::text, variance::text, status
  from shifts where user_id=(select id from users where email='p0.cashier@pharma.local') order by opened_at desc limit 1`)).rows[0];
log("dbShift",closed);
log("consoleErrors",errs.length);
await db.end();
await b.close();
