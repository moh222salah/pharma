import { chromium } from "playwright";
const B="http://localhost:3100"; const out={};
const br=await chromium.launch();
for (const [w,h] of [[1440,900],[393,852]]) {
  const ctx=await br.newContext({viewport:{width:w,height:h},locale:"ar-EG"});
  await ctx.addInitScript(()=>localStorage.setItem("pharma-theme","dark"));
  const p=await ctx.newPage();
  await p.goto(B+"/ar/login");
  await p.getByLabel("البريد الإلكتروني").fill("tmpqa@pharma.local");
  await p.getByLabel("كلمة المرور").fill(process.env.TMP_PASS);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(u=>!String(u).includes("login"),{timeout:30000});
  await p.goto(B+"/ar/pos"); await p.waitForSelector('[data-testid^="pos-product-"]',{timeout:30000});
  await p.waitForTimeout(1200);
  out[w]=await p.evaluate(()=>{
    const prices=[...document.querySelectorAll('[data-testid^="pos-product-"]')].map(t=>t.innerText.match(/([\d,.]+)\s*ج\.م/)?.[1]).filter(Boolean);
    const zero=prices.filter(x=>Number(x.replace(/,/g,""))===0).length;
    const names=[...document.querySelectorAll('[data-testid^="pos-product-"] .line-clamp-2')].map(e=>({t:e.textContent.trim(), h:e.getBoundingClientRect().height}));
    return { tiles:prices.length, zeroPrices:zero, sample:prices.slice(0,4), maxNameHeight: Math.max(...names.map(n=>Math.round(n.h))), ovf: document.documentElement.scrollWidth-document.documentElement.clientWidth };
  });
  await p.screenshot({path:`/downloads/shots/PR-pos-${w}.png`});
  await p.goto(B+"/ar/sales"); await p.waitForTimeout(900);
  out[`${w}-sales`]=await p.evaluate(()=>({ homeLeak: /الرئيسية/.test(document.body.innerText.replace(/الرئيسية\s*$/,"")), head: document.body.innerText.replace(/\n+/g," | ").slice(0,140) }));
  await p.screenshot({path:`/downloads/shots/PR-sales-${w}.png`});
  await ctx.close();
}
await br.close();
console.log(JSON.stringify(out,null,1));
