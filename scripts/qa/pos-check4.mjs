import { chromium } from "playwright";
const B="http://localhost:3100"; const out={};
const br=await chromium.launch();
async function login(ctx){
  const p=await ctx.newPage();
  await p.goto(B+"/ar/login");
  await p.getByLabel("البريد الإلكتروني").fill("p0.cashier@pharma.local");
  await p.getByLabel("كلمة المرور").fill(process.env.P0_CASHIER_PASS);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(u=>!String(u).includes("login"),{timeout:30000});
  return p;
}
for (const [w,h] of [[393,852],[1440,900]]) for (const th of ["dark","light"]) {
  const ctx=await br.newContext({viewport:{width:w,height:h},locale:"ar-EG"});
  await ctx.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  const p=await login(ctx);
  await p.goto(B+"/ar/pos"); await p.waitForSelector('[data-testid^="pos-product-"]',{timeout:30000});
  await p.waitForTimeout(800);
  await p.locator('[data-testid^="pos-product-"]').nth(0).click();
  await p.locator('[data-testid^="pos-product-"]').nth(1).click();
  await p.waitForTimeout(700);
  if (w<500) { const c=await p.$('[data-testid="pos-cart-count"]'); }
  out[`${w}-${th}`]=await p.evaluate(()=>{
    const words=[...document.querySelectorAll(".pos-cover-word")].map(e=>e.textContent.trim());
    const uniq=[...new Set(words)];
    const chipRow=document.querySelector('[data-testid="pos-category-chips"]');
    const chips=[...document.querySelectorAll('[data-testid^="pos-chip-"]')];
    const last=chips.length?chips[chips.length-1].getBoundingClientRect():null;
    const rr=chipRow?chipRow.getBoundingClientRect():null;
    const names=[...document.querySelectorAll('[data-testid^="pos-product-"] .line-clamp-2')].map(e=>e.textContent.trim());
    const de=document.documentElement;
    const pay=document.querySelector('[data-testid="pos-pay-open"]');
    return {
      cartLines:document.querySelectorAll("[data-cart-line]").length,
      coverWords:uniq.slice(0,8), genericCount:words.filter(x=>x==="صنف"||x==="Item").length,
      chips:chips.length, lastChipSliced: last&&rr ? last.right > rr.right + 1 : null,
      sampleNames:names.slice(0,3), hasGarbage: names.some(n=>/^[\d\s.]+$/.test(n)),
      ovf: de.scrollWidth-de.clientWidth,
      payVisible: pay? (pay.getBoundingClientRect().bottom<=innerHeight+1):null,
    };
  });
  await p.screenshot({path:`/downloads/shots/P4-${w}-${th}.png`});
  await ctx.close();
}
// dashboard comparison label + value
const ctx=await br.newContext({viewport:{width:1440,height:900},locale:"ar-EG"});
await ctx.addInitScript(()=>localStorage.setItem("pharma-theme","dark"));
const p=await login(ctx);
await p.goto(B+"/ar/today"); await p.waitForTimeout(1200);
out.dash=await p.evaluate(()=>{
  const labels=[...document.querySelectorAll(".hero-dash-fig-label")].map(e=>e.textContent.trim());
  const vals=[...document.querySelectorAll(".hero-dash-fig-value")].map(e=>e.textContent.trim());
  return {labels, vals};
});
await p.screenshot({path:"/downloads/shots/P4-dash-1440-dark.png"});
await ctx.close();
console.log(JSON.stringify(out,null,1));
await br.close();
