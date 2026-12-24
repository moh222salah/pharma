import { chromium } from "playwright";
const B="http://localhost:3100", CASH=process.env.P0_CASHIER_PASS;
const b=await chromium.launch();
for(const [w,th] of [[393,"dark"],[1440,"dark"],[1440,"light"]]){
  const c=await b.newContext({viewport:{width:w,height:w<500?844:900}});
  await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  const p=await c.newPage(); const errs=[]; p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,60));});
  await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
  await p.getByLabel("البريد الإلكتروني").fill("p0.cashier@pharma.local");
  await p.getByLabel("كلمة المرور").fill(CASH);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});
  await p.goto(`${B}/ar/pos`,{waitUntil:"networkidle"}); await p.waitForTimeout(1200);
  const tiles=p.locator('[data-testid^="pos-product-"]');
  const n=Math.min(3, await tiles.count());
  for(let i=0;i<n;i++){ await tiles.nth(i).click().catch(()=>{}); await p.waitForTimeout(200); }
  if(w<1024){ const cb=p.locator('button:has([data-testid="pos-cart-count"])').first(); if(await cb.count()) await cb.click().catch(()=>{}); await p.waitForTimeout(700); }
  const m=await p.evaluate(()=>{
    const pay=document.querySelector('[data-testid="pos-pay-open"]');
    const pane=document.querySelector("aside");
    const pr=pay?pay.getBoundingClientRect():null, ar=pane?pane.getBoundingClientRect():null;
    return {tiles:document.querySelectorAll('[data-testid^="pos-product-"]').length,
      payVisible: pay? pr.height>0 && (!ar || (pr.bottom<=window.innerHeight+2 && pr.top>=0)) : false,
      payInPane: pay&&ar ? (pr.bottom<=ar.bottom+2 && pr.top>=ar.top) : null,
      ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
      endLine:!!document.querySelector("[data-shelf-end]")};});
  console.log(`${w}-${th}`, JSON.stringify({...m,errors:errs.length}));
  await p.screenshot({path:`/downloads/shots/P2-${w}-${th}.png`,fullPage:false});
  await c.close();
}
await b.close();
