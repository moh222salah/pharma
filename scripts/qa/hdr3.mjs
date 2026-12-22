import { chromium } from "@playwright/test";
const b=await chromium.launch();
for (const w of [390,360]){
  const ctx=await b.newContext({viewport:{width:w,height:800},deviceScaleFactor:2});
  const p=await ctx.newPage(); const errs=[];
  p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,80))});
  await p.goto("http://localhost:3100/ar/login");
  await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(/\/ar\/today/); await p.waitForTimeout(1600);
  await p.screenshot({path:`/downloads/shots/hdr3-${w}.png`, clip:{x:0,y:0,width:w,height:70}});
  const d=await p.evaluate(()=>{
    const h=[...document.querySelectorAll('header.app-header')].find(x=>x.offsetParent!==null);
    const kids=[...h.querySelectorAll('a,button,[data-testid="connection-dot"]')].filter(e=>e.offsetParent!==null)
      .map(e=>{const r=e.getBoundingClientRect();return {id:e.getAttribute('data-testid')||e.getAttribute('aria-label')||e.innerText.trim().slice(0,10), w:Math.round(r.width), h:Math.round(r.height)}});
    const de=document.documentElement;
    return {kids, small:kids.filter(k=>k.w<44||k.h<44), docOverflow:de.scrollWidth-de.clientWidth,
      brandVisible:!!h.querySelector('a[aria-label="صيدلية"]')};
  });
  console.log(w, JSON.stringify(d), "errors", errs.length);
}
await b.close();
