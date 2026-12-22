import { chromium } from "@playwright/test";
const b=await chromium.launch(); const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
await p.goto("http://localhost:3100/ar/login");
await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(/\/ar\/today/);
await p.goto("http://localhost:3100/ar/customers"); await p.waitForTimeout(1500);
await p.screenshot({path:"/downloads/shots/scr-customers-390.png"});
const d=await p.evaluate(()=>{
  const list=document.querySelector('[data-list="customers"]');
  const btns=[...list.querySelectorAll("button")].map(b=>b.innerText.trim());
  const de=document.documentElement;
  const over=[...document.querySelectorAll("div,section,table,ul,header")].filter(e=>e.scrollWidth>e.clientWidth+1&&e.clientWidth>0).length;
  return {btns, over, docOverflow:de.scrollWidth-de.clientWidth};
});
console.log("customers390", JSON.stringify(d));
await b.close();
