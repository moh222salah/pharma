import { chromium } from "playwright";
const B="http://localhost:3100", CASH=process.env.P0_CASHIER_PASS;
const b=await chromium.launch(); const c=await b.newContext({viewport:{width:1440,height:900}});
const p=await c.newPage();
await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
await p.getByLabel("البريد الإلكتروني").fill("p0.cashier@pharma.local");
await p.getByLabel("كلمة المرور").fill(CASH);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});
await p.goto(`${B}/ar/pos`,{waitUntil:"networkidle"}); await p.waitForTimeout(800);
console.log(JSON.stringify(await p.evaluate(()=>{
  const s=document.querySelector('[data-testid="pos-search"]');
  const g=document.querySelector('input[placeholder], input[aria-label*="بحث"]');
  const cs=s?getComputedStyle(s):null;
  const ph=s?getComputedStyle(s,"::placeholder"):null;
  return {searchPlaceholderAttr:s?.getAttribute("placeholder"), searchAria:s?.getAttribute("aria-label"),
    color:cs?.color, phColor:ph?.color, phOpacity:ph?.opacity,
    globalPh:g?.getAttribute("placeholder"), tab:document.querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim(),
    tiles:document.querySelectorAll('[data-testid^="pos-product-"]').length};})));
await b.close();
