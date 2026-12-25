import { chromium } from "playwright";
const B="http://localhost:3100"; const br=await chromium.launch();
const ctx=await br.newContext({viewport:{width:1440,height:900},locale:"ar-EG"});
await ctx.addInitScript(()=>localStorage.setItem("pharma-theme","dark"));
const p=await ctx.newPage();
await p.goto(B+"/ar/login");
await p.getByLabel("البريد الإلكتروني").fill("p0.cashier@pharma.local");
await p.getByLabel("كلمة المرور").fill(process.env.P0_CASHIER_PASS);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(u=>!String(u).includes("login"),{timeout:30000});
await p.goto(B+"/ar/pos"); await p.waitForSelector('[data-testid^="pos-product-"]',{timeout:30000});
await p.waitForTimeout(600);
await p.locator('[data-testid^="pos-product-"]').nth(0).click();
await p.fill('[data-testid="pos-customer-search"]', "اختبار");
await p.waitForTimeout(900);
await p.locator('[data-testid="pos-customer-block"] li button').first().click();
await p.waitForTimeout(700);
await p.click('[data-testid="pos-pay-open"]'); await p.waitForTimeout(700);
await p.fill('[data-testid="pos-redeem"]', "40"); await p.waitForTimeout(400);
const info=await p.evaluate(()=>({
  value: document.querySelector('[data-testid="pos-redeem-value"]')?.textContent?.trim(),
  ceiling: document.querySelector('[data-testid="pos-redeem-block"]')?.innerText.replace(/\n/g," | "),
  track: document.querySelector('[data-testid="pos-redeem-track"]')?.style.width,
  ovf: document.documentElement.scrollWidth-document.documentElement.clientWidth,
}));
await p.screenshot({path:"/downloads/shots/RD-1440-dark-points.png"});
console.log(JSON.stringify(info));
await br.close();
