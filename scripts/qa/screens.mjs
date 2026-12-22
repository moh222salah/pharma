import { chromium } from "@playwright/test";
const BASE="http://127.0.0.1:3100", OUT="/downloads/shots";
const routes = (process.argv[2]||"sales,returns").split(",");
const b=await chromium.launch(); const errors=[];
for (const w of [1440,390]){
  const ctx=await b.newContext({viewport:{width:w,height:w===390?844:900},deviceScaleFactor:w===390?2:1.5});
  const p=await ctx.newPage();
  p.on("console",m=>{if(m.type()==="error")errors.push(`${w}:${m.text().slice(0,120)}`)});
  p.on("pageerror",e=>errors.push(`${w}:${String(e).slice(0,120)}`));
  await p.goto(BASE+"/ar/login");
  await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(/\/ar\/today/);
  for (const r of routes){
    await p.goto(`${BASE}/ar/${r}`); await p.waitForTimeout(1400);
    await p.screenshot({path:`${OUT}/scr-${r}-${w}.png`});
    const m=await p.evaluate(()=>{
      const de=document.documentElement;
      const over=[...document.querySelectorAll("div,section,table,ul,header")].filter(e=>e.scrollWidth>e.clientWidth+1&&e.clientWidth>0).slice(0,4).map(e=>({c:e.className.toString().slice(0,38),sw:e.scrollWidth,cw:e.clientWidth}));
      const h1=document.querySelector("h1")?.textContent;
      return {h1, docOverflow:de.scrollWidth-de.clientWidth, over,
        tables:document.querySelectorAll("table").length, cards:document.querySelectorAll(".card").length};
    });
    console.log(r, w, JSON.stringify(m));
  }
  await ctx.close();
}
console.log("errors", errors.length, errors.slice(0,4));
await b.close();
