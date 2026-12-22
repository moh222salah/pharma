import { chromium } from "@playwright/test";
const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});
const p=await ctx.newPage();
await p.goto("http://localhost:3100/ar/login");
await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(/\/ar\/today/); await p.waitForTimeout(1500);
const d=await p.evaluate(()=>{
  const hero=document.querySelector('[data-hero="dashboard"]');
  const block=[...hero.querySelectorAll('div')].find(d=>d.className.includes('sm:hidden')&&d.className.includes('items-start'));
  const label=block.querySelector('.hero-dash-fig-label');
  const value=block.querySelector('.hero-dash-fig-value');
  const lr=label.getBoundingClientRect(), vr=value.getBoundingClientRect();
  return {labelRight:Math.round(lr.right), valueRight:Math.round(vr.right), labelLeft:Math.round(lr.left), valueLeft:Math.round(vr.left),
    sameRight: Math.abs(lr.right-vr.right)<2, heroW:Math.round(hero.getBoundingClientRect().width)};
});
console.log(JSON.stringify(d));
await b.close();
