import { chromium } from "playwright";
import { assertTestBranch } from "./_guard.mjs";
const B="http://localhost:3100", CASH=process.env.P0_CASHIER_PASS;
await assertTestBranch(process.env.QA_USER ?? "qa.owner@pharma.local");
const out={};
const log=(k,v)=>{out[k]=v;console.log(k+": "+JSON.stringify(v));};
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844}});
const p=await c.newPage();
const errs=[]; p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,120));});
await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
await p.getByLabel("البريد الإلكتروني").fill("p0.cashier@pharma.local");
await p.getByLabel("كلمة المرور").fill(CASH);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});

// 1. open a shift from the till
await p.goto(`${B}/ar/pos`,{waitUntil:"networkidle"});
const openBtn=p.getByRole("button",{name:/فتح وردية/}).first();
log("openShiftOffered",await openBtn.count());
if(await openBtn.count()){
  await p.locator('input[aria-label]').first().fill("0");
  await openBtn.click();
  await p.waitForTimeout(2000);
  log("shiftOpenToast",(await p.locator("body").innerText()).includes("وردية"));
}

// 2. one cash sale on the till
const first=p.locator('[data-testid^="pos-product-"]').first();
await first.waitFor({timeout:20000});
await first.click();
await p.waitForTimeout(600);
const total=await p.locator('[data-testid="pos-total"]').innerText().catch(()=>"-");
log("cartTotal",total.replace(/[^\d.]/g,""));
// on a phone the cart is a sheet: open it, choose cash, complete
const cartBtn=p.locator('[data-testid="pos-cart-open"], button:has([data-testid="pos-cart-count"])').first();
if(await cartBtn.count()) await cartBtn.click().catch(()=>{});
await p.waitForTimeout(600);
await p.locator('[data-testid="pos-pay-cash"]').first().click().catch(()=>{});
await p.waitForTimeout(400);
const sheetDone=p.locator('[data-testid="pos-complete-sheet"]:visible');
const done=p.locator('[data-testid="pos-complete"]:visible');
if(await sheetDone.count()) await sheetDone.click(); else if(await done.count()) await done.click();
await p.waitForTimeout(2500);
log("saleDone",/تم|إيصال|فاتورة/.test(await p.locator("body").innerText()));
await p.screenshot({path:"/downloads/shots/shift-sale-390.png"});

// 3. close the shift and read what the report prints
await p.goto(`${B}/ar/shifts`,{waitUntil:"networkidle"});
const counted=p.locator('[data-testid="shift-counted"]');
log("closePanel",await counted.count());
if(await counted.count()){
  const before=await p.locator("body").innerText();
  const openCash=(before.match(/النقدية الافتتاحية[^\d]{0,20}([\d,.]+)/)||[])[1]||"0";
  log("openingCash",openCash);
  const sale=Number(total.replace(/[^\d.]/g,""))||0;
  await counted.fill(String(sale));
  await p.locator('input[aria-label="سبب الإرجاع"], input[aria-label]').nth(1).fill("تقفيل وردية اختبار من مراجعة الجودة").catch(()=>{});
  await p.locator('[data-testid="shift-close"]').click();
  await p.waitForTimeout(2500);
  const after=await p.locator("body").innerText();
  log("report",after.replace(/\s+/g," ").slice(0,400));
  await p.screenshot({path:"/downloads/shots/shift-closed-390.png",fullPage:true});
}
log("consoleErrors",errs.length);
await b.close();
