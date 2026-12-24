import { chromium } from "playwright";
import { assertTestBranch } from "./_guard.mjs";
const B="http://localhost:3100", OWN=process.env.P0_OWNER_PASS;
await assertTestBranch(process.env.QA_USER ?? "qa.owner@pharma.local");
const out={};
const log=(k,v)=>{out[k]=v;console.log(k+": "+JSON.stringify(v));};
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:1440,height:900}});
const p=await c.newPage();
const errs=[]; p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,120));});
await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p.getByLabel("كلمة المرور").fill(OWN);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});

// 1. retire the demo sale through the returns screen
await p.goto(`${B}/ar/returns`,{waitUntil:"networkidle"});
const select=p.locator('select[aria-label]').first();
const opts=await select.locator("option").evaluateAll(o=>o.map(x=>({v:x.value,t:x.innerText.trim()})));
log("optionCount",opts.length);
log("firstOptions",opts.slice(0,3));
const target=opts.find(o=>o.t.includes("68.00"));
log("picked",target?target.t:null);
if(target){
  await select.selectOption(target.v);
  await p.getByRole("button",{name:"عرض"}).first().click();
  await p.waitForTimeout(1500);
  const qty=p.locator('input[inputmode="numeric"]').first();
  await qty.fill("1");
  await p.getByLabel("سبب الإرجاع").fill("فاتورة اختبار من مراجعة الجودة — أُرجعت وأُعيدت للمخزون");
  await p.getByRole("button",{name:"تأكيد الإرجاع"}).click();
  await p.waitForTimeout(2500);
  const body=await p.locator("body").innerText();
  log("returnOk",/تم|أُرجعت|مرتجع/.test(body));
  log("afterReturn",body.slice(0,200).replace(/\n+/g," | "));
  await p.screenshot({path:"/downloads/shots/ret-1440.png"});
}

// 2. close the shift
await p.goto(`${B}/ar/shifts`,{waitUntil:"networkidle"});
const counted=p.locator('[data-testid="shift-counted"]');
log("closePanel",await counted.count());
if(await counted.count()){
  const txt=await p.locator("body").innerText();
  const m=txt.match(/(?:المتوقع|expected)[^\d]{0,24}([\d,]+\.?\d*)/i);
  log("expected",m?m[1]:null);
  await counted.fill((m?m[1]:"0").replace(/,/g,""));
  await p.locator('[data-testid="shift-close"]').click();
  await p.waitForTimeout(2500);
  const after=await p.locator("body").innerText();
  log("shiftClosed",/أُغلقت|تم إغلاق|closed/i.test(after));
  log("shiftAfter",after.slice(0,180).replace(/\n+/g," | "));
  await p.screenshot({path:"/downloads/shots/shift-close-1440.png"});
}

// 3. find a receipt and open it
await p.goto(`${B}/ar/sales`,{waitUntil:"networkidle"});
const search=p.locator('input[type="search"], input[placeholder]').first();
log("salesSearch",await search.count());
if(await search.count()){
  await search.fill("1069");
  await p.waitForTimeout(1500);
  const row=p.locator('a[href*="/receipt/"]').first();
  log("rowFound",await row.count());
  if(await row.count()){
    await row.click();
    await p.waitForTimeout(2500);
    log("receiptUrl",p.url().replace(B,""));
    log("receiptPaper",await p.locator(".receipt-paper").count());
    const t=await p.locator("body").innerText();
    log("receiptText",t.slice(0,160).replace(/\n+/g," | "));
    await p.screenshot({path:"/downloads/shots/receipt-open-1440.png"});
  }
}
log("consoleErrors",errs.length);
await b.close();
