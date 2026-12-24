import { chromium } from "playwright";
const B="https://pharma-phi-three.vercel.app";
const CASH=process.env.P0_CASHIER_PASS, OWN=process.env.P0_OWNER_PASS;
const out={};
const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:1440,height:900}});
const p=await ctx.newPage();
const errs=[]; p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,140));});
p.on("dialog",async d=>{out.dialog=d.message().slice(0,80);await d.dismiss();});
await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
await p.getByLabel("البريد الإلكتروني").fill("p0.cashier@pharma.local");
await p.getByLabel("كلمة المرور").fill(CASH);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:60000});
await p.goto(`${B}/ar/pos`,{waitUntil:"networkidle"});
await p.locator('[data-testid^="pos-product-"]').first().click();
await p.waitForTimeout(400);
await p.locator('[data-testid="pos-pay-cash"]').first().click();
await p.waitForTimeout(400);
const btn=p.locator('[data-testid="pos-complete"]:visible').first();
out.btnDisabled=await btn.isDisabled().catch(()=>"none");
await btn.click({timeout:8000}).catch(e=>{out.clickErr=String(e).slice(0,100);});
await p.waitForTimeout(3000);
const body=await p.locator("body").innerText();
out.afterSale=body.slice(0,400).replace(/\n+/g," | ");
out.hrefs=await p.locator('a[href*="/receipt/"]').evaluateAll(a=>a.map(x=>x.getAttribute("href")).slice(0,3));
out.toast=await p.locator('[data-testid*="toast"], .toast').first().innerText().catch(()=>null);
out.errors=errs;
const latest=await (await p.request.get(`${B}/api/sales?limit=1`)).text().catch(()=>"");
out.latestSale=latest.slice(0,160);
await p.screenshot({path:"/downloads/shots/pos-after-sale.png"});
await ctx.close();

// perf + a11y
for(const w of [390,1440]) for(const th of ["light","dark"]){
  try{
    const c=await b.newContext({viewport:{width:w,height:w===390?844:900}});
    await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
    const pg=await c.newPage();
    await pg.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
    await pg.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
    await pg.getByLabel("كلمة المرور").fill(OWN);
    await pg.getByRole("button",{name:"تسجيل الدخول"}).click();
    await pg.waitForURL(u=>!u.pathname.includes("/login"),{timeout:30000});
    await pg.evaluate(()=>{window.__v={lcp:0,cls:0,lt:0};
      new PerformanceObserver(l=>{for(const e of l.getEntries()) window.__v.lcp=Math.max(window.__v.lcp,e.startTime)}).observe({type:"largest-contentful-paint",buffered:true});
      new PerformanceObserver(l=>{for(const e of l.getEntries()) if(!e.hadRecentInput) window.__v.cls+=e.value}).observe({type:"layout-shift",buffered:true});
      new PerformanceObserver(l=>{for(const e of l.getEntries()) window.__v.lt+=e.duration}).observe({type:"longtask",buffered:true});
    }).catch(()=>{});
    await pg.goto(`${B}/ar/today`,{waitUntil:"load"});
    await pg.waitForTimeout(2500);
    const v=await pg.evaluate(()=>{const n=performance.getEntriesByType("navigation")[0]||{};
      const fcp=performance.getEntriesByName("first-contentful-paint")[0];
      return {lcp:Math.round(window.__v?.lcp||0),cls:+(window.__v?.cls||0).toFixed(3),longTaskMs:Math.round(window.__v?.lt||0),
        ttfb:Math.round(n.responseStart||0),load:Math.round(n.loadEventEnd||0),fcp:fcp?Math.round(fcp.startTime):null};});
    const t1=Date.now();
    await pg.locator('[data-need="expiring"]').click();
    await pg.locator("#needs-detail").waitFor({timeout:5000}).catch(()=>{});
    const interaction=Date.now()-t1;
    const a=await pg.evaluate(()=>{
      const named=e=>((e.getAttribute("aria-label")||e.getAttribute("title")||e.innerText||"").trim().length>0);
      const inter=[...document.querySelectorAll("button,a[href],input,select,textarea")].filter(e=>e.offsetParent!==null);
      const unnamed=inter.filter(e=>!named(e)&&!e.getAttribute("aria-labelledby")&&!(e.id&&document.querySelector(`label[for="${e.id}"]`))&&!e.closest("label"));
      const imgs=[...document.querySelectorAll("img")];
      return {interactive:inter.length,unnamed:unnamed.length,sample:unnamed.slice(0,3).map(e=>e.tagName+"."+String(e.className).slice(0,30)),
        imgs:imgs.length,imgsNoAlt:imgs.filter(i=>!i.hasAttribute("alt")).length,
        h1:document.querySelectorAll("h1").length,lang:document.documentElement.lang,dir:document.documentElement.dir,
        landmarks:document.querySelectorAll("main,nav,header,footer,aside").length};});
    out[`${w}-${th}`]={...v,interactionMs:interaction,...a};
    await c.close();
  }catch(e){ out[`${w}-${th}`]={error:String(e).slice(0,90)}; }
}
console.log(JSON.stringify(out,null,1));
await b.close();
