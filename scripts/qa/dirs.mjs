import { chromium } from "@playwright/test";
const tag=process.argv[2]||"A";
const b=await chromium.launch(); const errs=[];
for (const w of [1440,390]){
  const ctx=await b.newContext({viewport:{width:w,height:w===390?844:900},deviceScaleFactor:w===390?2:1.5});
  const p=await ctx.newPage();
  p.on("console",m=>{if(m.type()==="error")errs.push(`${w}:${m.text().slice(0,80)}`)});
  await p.goto("http://localhost:3100/ar/login");
  await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(/\/ar\/today/);
  for (const r of ["today","pos"]){
    await p.goto(`http://localhost:3100/ar/${r}`); await p.waitForTimeout(1600);
    await p.screenshot({path:`/downloads/shots/dir${tag}-${r}-${w}.png`});
    const de=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
    console.log(tag, r, w, "docOverflow", de);
  }
}
console.log("errors", errs.length, errs.slice(0,2));
await b.close();
