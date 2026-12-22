import { chromium } from "@playwright/test";
const OUT="/downloads/shots"; const b=await chromium.launch(); const errors=[];
for (const w of [1440,390]){
  const ctx=await b.newContext({viewport:{width:w,height:w===390?844:900},deviceScaleFactor:w===390?2:1.5});
  const p=await ctx.newPage();
  p.on("console",m=>{if(m.type()==="error")errors.push(m.text())});p.on("pageerror",e=>errors.push(String(e)));
  await p.goto("http://127.0.0.1:3100/ar/login");
  await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(/\/ar\/today/); await p.waitForTimeout(1500);
  await p.screenshot({path:`${OUT}/dash-${w}.png`});
  const m=await p.evaluate(()=>{
    const de=document.documentElement;
    const over=[...document.querySelectorAll("div,section,table,ul")].filter(e=>e.scrollWidth>e.clientWidth+1&&e.clientWidth>0).slice(0,5).map(e=>({c:e.className.toString().slice(0,40),sw:e.scrollWidth,cw:e.clientWidth}));
    return {docOverflow:de.scrollWidth-de.clientWidth, over, bars:document.querySelectorAll(".col-bar").length,
      text:document.body.innerText.replace(/\n+/g," | ").slice(0,520)};
  });
  console.log(w, JSON.stringify(m)); await ctx.close();
}
console.log("errors",errors.length,errors.slice(0,2)); await b.close();
