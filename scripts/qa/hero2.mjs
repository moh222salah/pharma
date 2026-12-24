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
const m=(p)=>p.evaluate(()=>{
  const hero=document.querySelector("[data-pos-hero]");
  const rail=document.querySelector(".pos-rail");
  const chips=document.querySelector(".pos-rail-chips");
  const search=document.querySelector('[data-testid="pos-search"]');
  const sort=document.querySelector('[data-testid="pos-sort"]');
  const cs=[...document.querySelectorAll('[data-testid^="pos-chip-"]')];
  const cr=chips.getBoundingClientRect();
  const visible=cs.filter(c=>{const r=c.getBoundingClientRect();return r.right>cr.left+2&&r.left<cr.right-2;}).length;
  const de=document.documentElement;
  const h1=[...document.querySelectorAll("h1")].map(e=>e.textContent.trim());
  const ind=document.querySelector(".pos-chip-ind");
  return {
    tabs:cs.length, visibleChips:visible, chipsScroll:Math.round(chips.scrollWidth-chips.clientWidth),
    searchW:Math.round(search.getBoundingClientRect().width),
    sortVisible: sort? (sort.getBoundingClientRect().right<=innerWidth+1):null,
    railOverflow:Math.round(rail.scrollWidth-rail.clientWidth),
    heroH:Math.round(hero.getBoundingClientRect().height),
    h1s:h1, pageOvf:de.scrollWidth-de.clientWidth,
    shiftNotice:!!document.querySelector('[data-testid="pos-shift-notice"]'),
    shiftCard:!!document.querySelector('[data-testid="pos-shift-closed"]'),
    groupFilter:!!document.querySelector('[data-testid="pos-group-filter"]'),
    indW: ind?Math.round(ind.getBoundingClientRect().width):null,
    indX: ind?Math.round(ind.getBoundingClientRect().left):null,
  };
});
for (const [w,h] of [[393,852],[1440,900]]) for (const th of ["dark","light"]) {
  const ctx=await br.newContext({viewport:{width:w,height:h},locale:"ar-EG"});
  await ctx.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  const p=await login(ctx);
  await p.goto(B+"/ar/pos"); await p.waitForSelector('[data-testid^="pos-product-"]',{timeout:30000});
  await p.waitForTimeout(800);
  const rest=await m(p);
  // pick a category to see the indicator slide and the secondary filter appear
  const chip=await p.$('[data-testid^="pos-chip-"]:nth-of-type(3)') || await p.locator('[data-testid^="pos-chip-"]').nth(2);
  await p.locator('[data-testid^="pos-chip-"]').nth(2).click();
  await p.waitForTimeout(600);
  const after=await m(p);
  out[`${w}-${th}`]={rest,afterChip:{indW:after.indW, indX:after.indX, groupFilter:after.groupFilter, tiles:await p.locator('[data-testid^="pos-product-"]').count()}};
  await p.screenshot({path:`/downloads/shots/H2-${w}-${th}.png`});
  // shift notice expands on tap
  if (rest.shiftNotice && w>=1024) { await p.click('[data-testid="pos-shift-notice"]'); await p.waitForTimeout(400);
    out[`${w}-${th}`].expanded=await m(p);
    await p.screenshot({path:`/downloads/shots/H2-${w}-${th}-shift.png`}); }
  await ctx.close();
}
console.log(JSON.stringify(out,null,1));
await br.close();
