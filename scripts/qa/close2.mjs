import { chromium } from "playwright";
const B="http://localhost:3100", OWN=process.env.P0_OWNER_PASS, CASH=process.env.P0_CASHIER_PASS;
const b=await chromium.launch(); const out={};
const log=(k,v)=>{out[k]=v;console.log(k+": "+JSON.stringify(v));};
// owner: open a receipt from the sales screen by its own link
{
  const c=await b.newContext({viewport:{width:1440,height:900}}); const p=await c.newPage();
  await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
  await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await p.getByLabel("كلمة المرور").fill(OWN);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});
  await p.goto(`${B}/ar/sales`,{waitUntil:"networkidle"});
  const href=await p.locator('a[href*="/receipt/"]').first().getAttribute("href");
  log("receiptHref",href);
  if(href){
    await p.goto(B+href,{waitUntil:"networkidle"});
    await p.waitForTimeout(1200);
    log("receiptUrl",p.url().replace(B,""));
    log("receiptPaper",await p.locator(".receipt-paper").count());
    const t=await p.locator("body").innerText();
    log("receiptSnippet",t.replace(/\s+/g," ").slice(0,180));
    await p.screenshot({path:"/downloads/shots/receipt-open-1440.png"});
  }
  await c.close();
}
// cashier: close the shift if the screen offers it
{
  const c=await b.newContext({viewport:{width:390,height:844}}); const p=await c.newPage();
  await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
  await p.getByLabel("البريد الإلكتروني").fill("p0.cashier@pharma.local");
  await p.getByLabel("كلمة المرور").fill(CASH);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});
  await p.goto(`${B}/ar/shifts`,{waitUntil:"networkidle"});
  log("cashierClosePanel",await p.locator('[data-testid="shift-counted"]').count());
  const txt=await p.locator("body").innerText();
  log("shiftSnippet",txt.replace(/\s+/g," ").slice(0,220));
  await p.screenshot({path:"/downloads/shots/shift-390.png",fullPage:true});
  await c.close();
}
await b.close();
