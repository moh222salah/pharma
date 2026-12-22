import { chromium } from "@playwright/test";
const BASE="http://127.0.0.1:3100", OUT="/downloads/shots";
const b = await chromium.launch(); const errors=[];
async function login(ctx){const p=await ctx.newPage();
 p.on("console",m=>{if(m.type()==="error")errors.push(m.text())});p.on("pageerror",e=>errors.push(String(e)));
 await p.goto(BASE+"/ar/login");
 await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
 await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
 await p.getByRole("button",{name:"تسجيل الدخول"}).click();
 await p.waitForURL(/\/ar\/today/); return p;}
const tag=process.argv[2]||"a";
for (const w of [1440,390]){
  const ctx=await b.newContext({viewport:{width:w,height:w===390?844:900},deviceScaleFactor:w===390?2:1.5});
  const p=await login(ctx);
  await p.goto(BASE+"/ar/pos"); await p.waitForTimeout(1800);
  // fill the cart the way a cashier does: two taps on the shelf
  const tiles = p.locator("[data-testid^=pos-product-]");
  await tiles.nth(0).click(); await p.waitForTimeout(250);
  await tiles.nth(2).click(); await p.waitForTimeout(250);
  await tiles.nth(2).click(); await p.waitForTimeout(400);
  await p.screenshot({path:`${OUT}/pos-${tag}-${w}.png`});
  const m=await p.evaluate(()=>{
    const de=document.documentElement;
    const over=[...document.querySelectorAll("div,section,table,ul")].filter(e=>e.scrollWidth>e.clientWidth+1&&e.clientWidth>0).slice(0,6).map(e=>({c:e.className.toString().slice(0,44),sw:e.scrollWidth,cw:e.clientWidth}));
    const total=document.querySelector("[data-testid=pos-total]")?.textContent;
    const lines=[...document.querySelectorAll(".cart-line")].length;
    return {docOverflow:de.scrollWidth-de.clientWidth, over, total, lines};
  });
  console.log(w, JSON.stringify(m));
  if (w===390){ await p.getByTestId("pos-open-cart").click(); await p.waitForTimeout(600); await p.screenshot({path:`${OUT}/pos-${tag}-cart-390.png`}); }
  await ctx.close();
}
console.log("errors",errors.length,errors.slice(0,3));
await b.close();
