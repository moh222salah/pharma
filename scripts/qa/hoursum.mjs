import { chromium } from "@playwright/test";
const b=await chromium.launch();
for (const w of [1440,390]){
  const ctx=await b.newContext({viewport:{width:w,height:w===390?844:900},deviceScaleFactor:w===390?2:1.5});
  const p=await ctx.newPage();
  await p.goto("http://127.0.0.1:3100/ar/login");
  await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(/\/ar\/today/); await p.waitForTimeout(1600);
  const m=await p.evaluate(()=>{
    const bars=[...document.querySelectorAll(".col-bar")].map(e=>e.parentElement.getAttribute("title")||"");
    const chartText=[...document.querySelectorAll("section")].map(s=>s.innerText).find(t=>t.includes("المبيعات بالساعة"))||"";
    const stat=[...document.querySelectorAll(".stat")].map(e=>e.innerText.replace(/\n/g," | "))[0];
    return {bars:bars.length, hours:bars.map(t=>t.split(":")[0]), chart:chartText.replace(/\n/g," | ").slice(0,160), stat,
      docOverflow:document.documentElement.scrollWidth-document.documentElement.clientWidth};
  });
  console.log(w, JSON.stringify(m));
  await p.screenshot({path:`/downloads/shots/dash-${w}.png`});
  await ctx.close();
}
await b.close();
