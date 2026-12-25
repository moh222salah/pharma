import { chromium } from "playwright";
const B="http://localhost:3100"; const out={};
const br=await chromium.launch();
async function run(w,h,th){
  const ctx=await br.newContext({viewport:{width:w,height:h},locale:"ar-EG"});
  await ctx.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  const p=await ctx.newPage();
  await p.goto(B+"/ar/login");
  await p.getByLabel("البريد الإلكتروني").fill("p0.cashier@pharma.local");
  await p.getByLabel("كلمة المرور").fill(process.env.P0_CASHIER_PASS);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(u=>!String(u).includes("login"),{timeout:30000});
  await p.goto(B+"/ar/pos"); await p.waitForSelector('[data-testid^="pos-product-"]',{timeout:30000});
  await p.waitForTimeout(600);
  await p.locator('[data-testid^="pos-product-"]').nth(0).click();
  if (w<1024) { await p.click('[data-testid="pos-open-cart"]'); await p.waitForTimeout(500); }
  await p.waitForTimeout(400);
  await p.fill('[data-testid="pos-customer-search"]', "اختبار");
  await p.waitForTimeout(900);
  const hits = await p.locator('[data-testid="pos-customer-block"] li button').count();
  if (hits) { await p.locator('[data-testid="pos-customer-block"] li button').first().click(); await p.waitForTimeout(900); }
  const info = await p.evaluate(()=>{
    const name=document.querySelector('[data-testid="pos-customer-name"]')?.textContent?.trim();
    const preview=document.querySelector('[data-testid="pos-points-preview"]')?.textContent?.trim();
    const de=document.documentElement;
    return { attached:!!name, name, preview, ovf: de.scrollWidth-de.clientWidth };
  });
  await p.screenshot({path:`/downloads/shots/LY-${w}-${th}.png`});
  out[`${w}-${th}`]={hits, ...info};
  await ctx.close();
}
for (const [w,h] of [[393,852],[1440,900]]) for (const th of ["dark","light"]) await run(w,h,th);
await br.close();
console.log(JSON.stringify(out,null,1));
