import { chromium } from "@playwright/test";
const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}});
await p.goto("http://localhost:3100/ar/login");
await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(/\/ar\/today/); await p.waitForTimeout(1200);
const d=await p.evaluate(()=>{
  const aside=document.querySelector('aside.side')||document.querySelector('.side');
  const link=aside?.querySelector('.nav-link:not(.nav-link-active)');
  const span=link?.querySelector('span:last-child');
  const cs=link?getComputedStyle(link):null, ss=span?getComputedStyle(span):null;
  return {linkColor:cs?.color, spanColor:ss?.color, asideBg:aside?getComputedStyle(aside).backgroundColor:null,
    html:link?.outerHTML.slice(0,160)};
});
console.log(JSON.stringify(d));
await b.close();
