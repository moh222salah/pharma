import { chromium } from "playwright";
import { assertTestBranch } from "./_guard.mjs";
const B="http://localhost:3100", CASH=process.env.P0_CASHIER_PASS;
await assertTestBranch(process.env.QA_USER ?? "qa.owner@pharma.local");
const out={};
const log=(k,v)=>{out[k]=v;console.log(k+": "+JSON.stringify(v));};
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:1440,height:900}});
const p=await c.newPage();
const errs=[]; p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,120));});
await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
await p.getByLabel("البريد الإلكتروني").fill("p0.cashier@pharma.local");
await p.getByLabel("كلمة المرور").fill(CASH);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});

await p.goto(`${B}/ar/pos`,{waitUntil:"networkidle"});
// the till's cart is a sheet on a phone: open it to reach the shift card
const cartOpenBtn=p.locator('button:has([data-testid="pos-cart-count"]), [data-testid="pos-cart-open"]').first();
if(await cartOpenBtn.count()) await cartOpenBtn.click().catch(()=>{});
await p.waitForTimeout(700);
const openBtn=p.getByRole("button",{name:/فتح وردية/}).first();
log("openShiftOffered",await openBtn.count());
if(await openBtn.count()){
  await p.locator('input[aria-label]').first().fill("0");
  await openBtn.click();
  await p.waitForTimeout(2000);
  log("opened",!(await p.getByRole("button",{name:/فتح وردية/}).count()));
}
await p.screenshot({path:"/downloads/shots/shift-open-390.png"});

// sell one item for cash
await p.locator('[data-testid="pos-product-"]').count().catch(()=>0);
const first=p.locator('[data-testid^="pos-product-"]').first();
await first.click();
await p.waitForTimeout(600);
const cartOpenBtn2=p.locator('button:has([data-testid="pos-cart-count"])').first();
if(await cartOpenBtn2.count()) await cartOpenBtn2.click().catch(()=>{});
await p.waitForTimeout(700);
const totalTxt=await p.locator('[data-testid="pos-total"]').innerText().catch(()=>"0");
const sale=Number(totalTxt.replace(/[^\d.]/g,""))||0;
log("total",sale);
await p.locator('[data-testid="pos-pay-cash"]').first().click().catch(()=>{});
await p.waitForTimeout(500);
await p.locator('[data-testid="pos-complete"]:visible').first().click();
await p.waitForTimeout(3000);
const body=await p.locator("body").innerText();
log("saleCompleted",/إيصال|تم البيع|فاتورة|#\d/.test(body));
await p.screenshot({path:"/downloads/shots/shift-sale-390.png"});

// close the shift with exactly the cash the drawer should hold
await p.setViewportSize({width:390,height:844});
await p.goto(`${B}/ar/shifts`,{waitUntil:"networkidle"});
const counted=p.locator('[data-testid="shift-counted"]');
log("closePanel",await counted.count());
if(await counted.count()){
  const before=await p.locator("body").innerText();
  const openCash=(before.match(/النقدية الافتتاحية[^\d]{0,24}([\d,.]+)/)||[])[1]||"0";
  log("openingCashShown",openCash);
  await counted.fill(String(sale));
  await p.locator('[data-testid="shift-close"]').click();
  await p.waitForTimeout(3000);
  const after=await p.locator("body").innerText();
  log("report",after.replace(/\s+/g," ").slice(0,420));
  await p.screenshot({path:"/downloads/shots/shift-closed-390.png",fullPage:true});
}
log("consoleErrors",errs.length);
await b.close();
