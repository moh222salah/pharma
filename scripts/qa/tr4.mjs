import { chromium } from "@playwright/test";
const b=await chromium.launch();
for (const w of [1440,390]){
  const ctx=await b.newContext({viewport:{width:w,height:w===390?844:900},deviceScaleFactor:w===390?2:1.5});
  const p=await ctx.newPage(); const errs=[];
  p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,80))});
  await p.goto("http://localhost:3100/ar/login");
  await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(/\/ar\/today/);
  await p.goto("http://localhost:3100/ar/transfers"); await p.waitForTimeout(1600);
  await p.screenshot({path:`/downloads/shots/scr-transfers-${w}.png`});
  const d=await p.evaluate(()=>{
    const cards=[...document.querySelectorAll(".card")].slice(0,4).map(c=>c.innerText.replace(/\n/g," | "));
    const de=document.documentElement;
    const over=[...document.querySelectorAll("div,section,table,ul,header")].filter(e=>e.scrollWidth>e.clientWidth+1&&e.clientWidth>0).length;
    return {cards, over, docOverflow:de.scrollWidth-de.clientWidth};
  });
  console.log(w, JSON.stringify(d), "errors", errs.length);
}
await b.close();
