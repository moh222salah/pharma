import { chromium } from "@playwright/test";
const b=await chromium.launch();
for (const w of [390,360]) for (const theme of ["day","night"]){
  const ctx=await b.newContext({viewport:{width:w,height:844},deviceScaleFactor:2});
  await ctx.addInitScript(t=>{try{localStorage.setItem("pharma-theme",t)}catch{}}, theme==="night"?"dark":"light");
  const p=await ctx.newPage(); const errs=[];
  p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,70))});
  await p.goto("http://localhost:3100/ar/login");
  await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(/\/ar\/today/); await p.waitForTimeout(1600);
  await p.screenshot({path:`/downloads/shots/hero3-${theme}-${w}.png`});
  const d=await p.evaluate(()=>{
    const hero=document.querySelector('[data-hero="dashboard"]');
    const txt=hero.innerText.replace(/\n/g," | ");
    const quick=document.querySelector('nav.grid')?.getBoundingClientRect().top;
    const small=[...hero.querySelectorAll('*')].filter(e=>e.textContent.trim()&&parseFloat(getComputedStyle(e).fontSize)<12).length;
    return {h:Math.round(hero.getBoundingClientRect().height), quickTop:Math.round(quick), txt, small,
      docOverflow:document.documentElement.scrollWidth-document.documentElement.clientWidth};
  });
  console.log(w, theme, JSON.stringify(d), "errors", errs.length);
}
await b.close();
