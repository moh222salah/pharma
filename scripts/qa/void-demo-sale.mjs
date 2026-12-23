import { chromium, devices } from "playwright";
const BASE="http://127.0.0.1:3100"; const PASS=process.env.P0_OWNER_PASS; const SALE=process.env.SALE_ID;
const b=await chromium.launch();
const ctx=await b.newContext({...devices["iPhone 13"],viewport:{width:390,height:844}});
const page=await ctx.newPage();
await page.goto(`${BASE}/ar/login`,{waitUntil:"domcontentloaded"});
await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await page.getByLabel("كلمة المرور").fill(PASS);
await page.getByRole("button",{name:"تسجيل الدخول"}).click();
await page.waitForURL(/\/ar\/(today|pos|shifts)/,{timeout:30000});
const lines=await (await page.request.get(`${BASE}/api/sales?limit=1&sale_id=${SALE}`)).json().catch(()=>null);
const res=await page.request.post(`${BASE}/api/returns`,{data:{
  client_id:`qa-void-${Date.now()}`,
  sale_id:SALE,
  reason:"عرض تجريبي لواجهة الإيصال الليلي — أُبطل وأُعيد للمخزون",
  lines:[{sale_line_id:"9b05aaa4-0002-4313-9677-ec6cbf3b1d61",qty:1}],
}});
console.log("return status:", res.status(), (await res.text()).slice(0,160));
await b.close();
