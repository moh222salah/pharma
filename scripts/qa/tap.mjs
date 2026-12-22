import { chromium } from "@playwright/test";
const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}});
await p.goto("http://localhost:3100/ar/login");
await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(/\/ar\/today/); await p.waitForTimeout(1500);
const before=await p.evaluate(()=>document.querySelectorAll('[aria-pressed]').length);
// tap the tallest bar: pick the column whose bar is highest
const idx=await p.evaluate(()=>{
  const cols=[...document.querySelectorAll('[aria-pressed]')];
  let best=0,bi=0;
  cols.forEach((c,i)=>{const bar=c.querySelector('.col-bar'); const h=bar?parseFloat(bar.style.height):0; if(h>best){best=h;bi=i}});
  return bi;
});
const cols=await p.locator('[aria-pressed]');
await cols.nth(idx).click(); await p.waitForTimeout(600);
const after=await p.evaluate(()=>{
  const pressed=[...document.querySelectorAll('[aria-pressed="true"]')];
  const card=[...document.querySelectorAll('section')].find(s=>s.innerText.includes('المبيعات بالساعة'));
  return {pressedCount:pressed.length, pressedLabel:pressed[0]?.innerText.replace(/\n/g,'/'),
    dimmed:[...document.querySelectorAll('[aria-pressed="false"]')].slice(0,2).map(e=>getComputedStyle(e).opacity),
    cardText:card?card.innerText.replace(/\n/g,' | ').slice(0,160):null};
});
await p.screenshot({path:"/downloads/shots/dash-tap-1440.png"});
console.log(JSON.stringify({bars:before, after}));
await b.close();
