import { chromium } from "@playwright/test";
const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2});
const p=await ctx.newPage();
await p.goto("http://127.0.0.1:3100/ar/login");
await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(/\/ar\/today/); await p.waitForTimeout(1200);
const out = await p.evaluate(()=>[...document.querySelectorAll("nav a.quick")].map(a=>{
  const t=a.querySelector("span:last-child"); const r=t.getBoundingClientRect();
  return {text:JSON.stringify(t.textContent), w:Math.round(r.width), h:Math.round(r.height), fs:getComputedStyle(t).fontSize, ls:getComputedStyle(t).letterSpacing};
}));
console.log(JSON.stringify(out,null,1));
await p.screenshot({path:"/downloads/shots/quick-1440.png", clip:{x:20,y:170,width:1180,height:90}});
await b.close();
