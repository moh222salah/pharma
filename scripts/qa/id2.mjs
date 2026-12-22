import { chromium } from "@playwright/test";
const b=await chromium.launch();
for (const w of [1440,390]){
  for (const theme of ["day","night"]){
    const ctx=await b.newContext({viewport:{width:w,height:w===390?844:900},deviceScaleFactor:w===390?2:1.5});
    await ctx.addInitScript((t)=>{try{localStorage.setItem("pharma-theme",t)}catch{}}, theme==="night"?"dark":"light");
    const p=await ctx.newPage(); const errs=[];
    p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,70))});
    await p.goto("http://localhost:3100/ar/login");
    await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
    await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
    await p.getByRole("button",{name:"تسجيل الدخول"}).click();
    await p.waitForURL(/\/ar\/today/); await p.waitForTimeout(1200);
    await p.waitForTimeout(700);
    await p.screenshot({path:`/downloads/shots/id2-${theme}-${w}.png`});
    if (w===390){
      await p.getByTestId("header-menu").click(); await p.waitForTimeout(700);
      await p.screenshot({path:`/downloads/shots/id2-${theme}-drawer-${w}.png`});
    }
    const d=await p.evaluate(()=>({
      theme:document.documentElement.getAttribute("data-theme")||"light",
      h1:document.querySelector("h1")?.innerText,
      nav:document.querySelector('.side .nav-link-active')?.innerText.trim(),
      sideBg:getComputedStyle(document.querySelector('.side')).backgroundColor,
      docOverflow:document.documentElement.scrollWidth-document.documentElement.clientWidth
    }));
    console.log(w, theme, JSON.stringify(d), "errors", errs.length);
  }
}
await b.close();
