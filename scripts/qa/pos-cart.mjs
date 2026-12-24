import { chromium } from "playwright";
const B="http://localhost:3100", OWN=process.env.P0_OWNER_PASS;
const b=await chromium.launch(); const out={};
const log=(k,v)=>{out[k]=v;console.log(k+": "+JSON.stringify(v));};
const c0=await b.newContext({viewport:{width:1280,height:900}}); const p0=await c0.newPage();
await p0.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
await p0.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p0.getByLabel("كلمة المرور").fill(OWN);
await p0.getByRole("button",{name:"تسجيل الدخول"}).click();
await p0.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});
const st=await c0.storageState(); await c0.close();
for(const [w,th] of [[393,"light"],[768,"light"],[1440,"light"],[1440,"dark"]]){
  const c=await b.newContext({viewport:{width:w,height:w<500?844:900},storageState:st});
  await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  const p=await c.newPage(); const errs=[]; p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,70));});
  await p.goto(`${B}/ar/pos`,{waitUntil:"networkidle"});
  await p.waitForTimeout(1200);
  // put three items in the basket
  const tiles=p.locator('[data-testid^="pos-product-"]');
  for(let i=0;i<3;i++){ await tiles.nth(i).click().catch(()=>{}); await p.waitForTimeout(250); }
  if(w<1024){ const cartBtn=p.locator('button:has([data-testid="pos-cart-count"])').first(); if(await cartBtn.count()) await cartBtn.click().catch(()=>{}); await p.waitForTimeout(700); }
  const m=await p.evaluate(()=>({ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    lines:document.querySelectorAll("[data-cart-line]").length,
    total:document.querySelector('[data-testid="pos-total"]')?.textContent,
    totalSize:document.querySelector('[data-testid="pos-total"]')?getComputedStyle(document.querySelector('[data-testid="pos-total"]')).fontSize:null,
    deadRight:(()=>{const main=document.querySelector("main"); if(!main) return null;
      const grid=main.querySelector(".grid"); return grid?Math.round(main.getBoundingClientRect().width-grid.getBoundingClientRect().width):null;})()}));
  log(`${w}-${th}`,{...m,errors:errs.length});
  await p.screenshot({path:`/downloads/shots/poscart-${w}-${th}.png`,fullPage:w<500});
  await c.close();
}
await b.close();
