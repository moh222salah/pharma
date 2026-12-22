import { chromium } from "@playwright/test";
const b=await chromium.launch();
for (const w of [1440,390]){
  const ctx=await b.newContext({viewport:{width:w,height:w===390?844:900},deviceScaleFactor:w===390?2:1.5});
  const p=await ctx.newPage(); const errs=[];
  p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,90))});
  await p.goto("http://localhost:3100/ar/login");
  await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(/\/ar\/today/); await p.waitForTimeout(1800);
  await p.screenshot({path:`/downloads/shots/hdr2-${w}.png`});
  const d=await p.evaluate(()=>{
    const hs=[...document.querySelectorAll('header.app-header')];
    const vis=hs.filter(h=>h.offsetParent!==null);
    const one=vis[0];
    const kids=one?[...one.querySelectorAll('a,button,[data-testid="connection-dot"]')].filter(e=>e.offsetParent!==null).map(e=>e.getAttribute('data-testid')||e.getAttribute('aria-label')||e.innerText.trim()).filter(Boolean):[];
    const dot=document.querySelector('[data-testid="connection-dot"]');
    const label=document.querySelector('[data-testid="connection-label"]');
    const de=document.documentElement;
    return {visibleHeaders:vis.length, controls:kids,
      dotOnline:dot?.getAttribute('data-online'), dotLabel:label?.textContent,
      ring:!!document.querySelector('.conn-ring'),
      docOverflow:de.scrollWidth-de.clientWidth};
  });
  console.log(w, JSON.stringify(d), "errors", errs.length);
}
await b.close();
