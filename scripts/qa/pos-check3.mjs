import { chromium } from "playwright";
const B="http://localhost:3100";
const out={};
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
  await p.waitForTimeout(900);
  // add two lines if the shift allows it
  const tiles=await p.locator('[data-testid^="pos-product-"]').count();
  for (const i of [0,1]) { try{ await p.locator('[data-testid^="pos-product-"]').nth(i).click({timeout:4000}); }catch{} }
  await p.waitForTimeout(600);
  const m=await p.evaluate(()=>{
    const pay=document.querySelector('[data-testid="pos-pay-open"]');
    const pane=pay?pay.closest("aside"):null;
    const r=x=>x?x.getBoundingClientRect():null;
    const pr=r(pay), par=r(pane);
    const de=document.documentElement;
    const ph=document.querySelector('[data-testid="pos-search"]');
    const c=ph?getComputedStyle(ph,"::placeholder").color:"";
    return {
      tiles:document.querySelectorAll('[data-testid^="pos-product-"]').length,
      chips:document.querySelectorAll('[data-testid^="pos-chip-"]').length,
      select:!!document.querySelector('[data-testid="pos-category-select"]'),
      showMore:!!document.querySelector('[data-testid="pos-show-more"]'),
      endLine:!!document.querySelector('[data-shelf-end]'),
      payVisible: pr? (pr.top>=0 && pr.bottom<=innerHeight+1) : false,
      payInPane: (pr&&par)? (pr.bottom<=par.bottom+1 && pr.top>=par.top-1) : false,
      payGapToPaneBottom: (pr&&par)? Math.round(par.bottom-pr.bottom) : null,
      shiftBanner:!!document.querySelector('[data-testid="pos-shift-closed"]'),
      shiftOpenChip:!!document.querySelector('[data-testid="pos-shift-open"]'),
      axisTicks:[...document.querySelectorAll("svg")].length,
      ovf: de.scrollWidth-de.clientWidth,
      phColor:c,
      cartLines:document.querySelectorAll('[data-cart-line]').length,
    };
  });
  out[`${w}-${th}`]=m;
  await p.screenshot({path:`/downloads/shots/P3-${w}-${th}.png`});
  if(w===1440&&th==="dark") await p.screenshot({path:"/downloads/shots/P3-1440-dark-full.png",fullPage:true});
  await ctx.close();
}
// hourly chart on the dashboard at 1440
const ctx=await br.newContext({viewport:{width:1440,height:900},locale:"ar-EG"});
await ctx.addInitScript(()=>localStorage.setItem("pharma-theme","dark"));
const p=await login(ctx);
await p.goto(B+"/ar/today"); await p.waitForTimeout(1200);
const chart=await p.evaluate(()=>{
  const bars=[...document.querySelectorAll(".col-bar")];
  const bw=bars.map(b=>Math.round(b.getBoundingClientRect().width));
  return {bars:bars.length, maxBarWidth: bw.length?Math.max(...bw):0};
});
out.chart=chart;
await p.screenshot({path:"/downloads/shots/P3-chart-1440-dark.png"});
await ctx.close();
console.log(JSON.stringify(out,null,1));
await br.close();
