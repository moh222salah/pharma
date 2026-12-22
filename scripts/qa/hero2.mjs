import { chromium } from "@playwright/test";
const b=await chromium.launch();
for (const w of [1440,390]) for (const theme of ["day","night"]){
  const ctx=await b.newContext({viewport:{width:w,height:w===390?844:900},deviceScaleFactor:w===390?2:1.5});
  await ctx.addInitScript(t=>{try{localStorage.setItem("pharma-theme",t)}catch{}}, theme==="night"?"dark":"light");
  const p=await ctx.newPage(); const errs=[];
  p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,70))});
  await p.goto("http://localhost:3100/ar/login");
  await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(/\/ar\/today/); await p.waitForTimeout(1600);
  await p.screenshot({path:`/downloads/shots/hero2-${theme}-${w}.png`});
  const d=await p.evaluate(()=>{
    const hero=document.querySelector('[data-hero="dashboard"]');
    const r=hero.getBoundingClientRect();
    const quick=document.querySelector('nav.grid')?.getBoundingClientRect();
    const tiles=[...document.querySelectorAll('.quick-icon, .stat-icon')].slice(0,4).map(t=>getComputedStyle(t).backgroundColor);
    const action=document.querySelector('.hero-dash-action');
    const acs=action?getComputedStyle(action):null;
    const small=[...hero.querySelectorAll('*')].filter(e=>e.textContent.trim()&&parseFloat(getComputedStyle(e).fontSize)<12).length;
    return {heroH:Math.round(r.height), quickTop:quick?Math.round(quick.top):null,
      tilesNeutral:tiles, actionBg:acs?.backgroundColor, actionBorder:acs?.borderColor,
      actionW:action?Math.round(action.getBoundingClientRect().width):null,
      actionH:action?Math.round(action.getBoundingClientRect().height):null,
      textUnder12:small, docOverflow:document.documentElement.scrollWidth-document.documentElement.clientWidth};
  });
  console.log(w, theme, JSON.stringify(d), "errors", errs.length);
}
await b.close();
