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
  // a customer to attach, created through the API and removed by the teardown afterwards
  await p.evaluate(async ()=>{
    await fetch("/api/customers",{method:"POST",headers:{"content-type":"application/json"},
      body: JSON.stringify({ name:"اختبار ولاء", phone:"0100"+String(Date.now()).slice(-7) })});
  });
  await p.goto(B+"/ar/pos"); await p.waitForSelector('[data-testid^="pos-product-"]',{timeout:30000});
  await p.waitForTimeout(600);
  await p.locator('[data-testid^="pos-product-"]').nth(0).click();
  await p.locator('[data-testid^="pos-product-"]').nth(1).click();
  if (w<1024) { await p.click('[data-testid="pos-open-cart"]'); await p.waitForTimeout(500); }
  await p.fill('[data-testid="pos-customer-search"]', "اختبار");
  await p.waitForTimeout(900);
  const hits = await p.locator('[data-testid="pos-customer-block"] li button').count();
  if (hits) { await p.locator('[data-testid="pos-customer-block"] li button').first().click(); await p.waitForTimeout(700); }
  await p.click('[data-testid="pos-pay-open"]');
  await p.waitForTimeout(700);
  const emptyState = await p.evaluate(()=>({ ceilingVisibleBefore: !!document.querySelector('[data-testid="pos-redeem-block"]')?.innerText.includes("أقصى خصم") }));
  await p.fill('[data-testid="pos-redeem"]', "3");
  await p.waitForTimeout(400);
  const afterTyping = await p.evaluate(()=>({
    value: document.querySelector('[data-testid="pos-redeem-value"]')?.textContent?.trim(),
    ceilingShown: !!document.querySelector('[data-testid="pos-redeem-block"]')?.innerText.includes("أقصى خصم"),
    trackWidth: document.querySelector('[data-testid="pos-redeem-track"]')?.style.width,
    ovf: document.documentElement.scrollWidth-document.documentElement.clientWidth,
  }));
  await p.screenshot({path:`/downloads/shots/RD-${w}-${th}.png`});
  out[`${w}-${th}`]={hits, emptyState, afterTyping};
  await ctx.close();
}
for (const [w,h] of [[393,852],[1440,900]]) for (const th of ["dark","light"]) await run(w,h,th);
await br.close();
console.log(JSON.stringify(out,null,1));
