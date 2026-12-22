import { chromium } from "@playwright/test";
const b=await chromium.launch(); const p=await b.newPage({viewport:{width:390,height:844}});
await p.goto("http://localhost:3100/ar/login");
await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(/\/ar\/today/);
await p.goto("http://localhost:3100/ar/pos"); await p.waitForTimeout(1800);
const d=await p.evaluate(()=>{
  const cards=[...document.querySelectorAll('[data-testid^="pos-product-"]')];
  let amber=0, amberNoTag=0, neutral=0, tagNoAmber=0;
  for (const c of cards){
    const col=getComputedStyle(c).borderTopColor;
    const isAmber=col.includes("180, 83, 9");
    const tag=c.innerText.includes("قريب الانتهاء");
    if(isAmber) amber++; else neutral++;
    if(isAmber&&!tag) amberNoTag++;
    if(tag&&!isAmber) tagNoAmber++;
  }
  return {total:cards.length, amber, neutral, amberNoTag, tagNoAmber};
});
console.log(JSON.stringify(d));
await b.close();
