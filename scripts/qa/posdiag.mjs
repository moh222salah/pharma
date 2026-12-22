import { chromium } from "@playwright/test";
const b=await chromium.launch(); const p=await b.newPage({viewport:{width:390,height:844}});
await p.goto("http://localhost:3100/ar/login");
await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(/\/ar\/today/);
await p.goto("http://localhost:3100/ar/pos"); await p.waitForTimeout(1800);
const d=await p.evaluate(()=>{
  const cards=[...document.querySelectorAll('[data-testid^="pos-product-"]')].slice(0,8).map(c=>({
    sku:c.getAttribute("data-testid").replace("pos-product-",""),
    border:getComputedStyle(c).borderTopColor,
    tag:c.innerText.includes("قريب الانتهاء"),
    txt:c.innerText.replace(/\n/g,"/").slice(0,60)}));
  const sel=document.querySelector('select[aria-label="التصنيفات"]');
  return {cards, catOpt: sel?[...sel.options].map(o=>o.text):null};
});
console.log(JSON.stringify(d,null,1));
await b.close();
