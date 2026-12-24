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
const measure=(p)=>p.evaluate(()=>{
  const hero=document.querySelector("[data-pos-hero]");
  const rail=document.querySelector(".pos-rail");
  const chips=document.querySelector(".pos-rail-chips");
  const cs=[...document.querySelectorAll('[data-testid^="pos-chip-"]')];
  const cr=chips?chips.getBoundingClientRect():null;
  const sliced=cs.filter(c=>{const r=c.getBoundingClientRect();return r.left<cr.left-1||r.right>cr.right+1;}).length;
  const de=document.documentElement;
  return {
    heroH: hero?Math.round(hero.getBoundingClientRect().height):null,
    titleSize: hero?getComputedStyle(hero.querySelector(".pos-hero-title")).fontSize:null,
    statusOpacity: hero?getComputedStyle(hero.querySelector(".pos-hero-status")).opacity:null,
    railOverflow: rail?Math.round(rail.scrollWidth-rail.clientWidth):null,
    chipsScrollable: chips?Math.round(chips.scrollWidth-chips.clientWidth):null,
    chips: cs.length, slicedChips: sliced,
    pageOvf: de.scrollWidth-de.clientWidth,
    stickyPos: hero?getComputedStyle(hero).position:null,
    sortLabel: document.querySelector('[data-testid="pos-sort"]')?.textContent?.trim(),
    kbd: !!document.querySelector(".pos-kbd"),
    tiles: document.querySelectorAll('[data-testid^="pos-product-"]').length,
  };
});
for (const [w,h] of [[393,852],[768,900],[1440,900]]) for (const th of ["dark","light"]) {
  if (w===768 && th==="light") continue;
  const ctx=await br.newContext({viewport:{width:w,height:h},locale:"ar-EG"});
  await ctx.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  const p=await login(ctx);
  await p.goto(B+"/ar/pos"); await p.waitForSelector('[data-testid^="pos-product-"]',{timeout:30000});
  await p.waitForTimeout(700);
  out[`${w}-${th}`]={rest:await measure(p)};
  if (w!==768) await p.screenshot({path:`/downloads/shots/H-${w}-${th}-rest.png`});
  await p.evaluate(()=>window.scrollBy(0,420)); await p.waitForTimeout(600);
  out[`${w}-${th}`].compact=await measure(p);
  if (w!==768) await p.screenshot({path:`/downloads/shots/H-${w}-${th}-compact.png`});
  await ctx.close();
}
console.log(JSON.stringify(out,null,1));
await br.close();
