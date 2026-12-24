import { chromium } from "playwright";
const B="http://localhost:3100", OWN=process.env.P0_OWNER_PASS, CASH=process.env.P0_CASHIER_PASS;
const b=await chromium.launch(); const out={};
const log=(k,v)=>{out[k]=v;console.log(k+": "+JSON.stringify(v));};
async function st(e,pw){const c=await b.newContext({viewport:{width:1280,height:900}});const p=await c.newPage();
 await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
 await p.getByLabel("البريد الإلكتروني").fill(e); await p.getByLabel("كلمة المرور").fill(pw);
 await p.getByRole("button",{name:"تسجيل الدخول"}).click();
 await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});
 const s=await c.storageState(); await c.close(); return s;}
const own=await st("p0.owner@pharma.local",OWN);
for(const [w,th] of [[360,"light"],[393,"light"],[768,"light"],[1440,"light"],[1440,"dark"]]){
  const c=await b.newContext({viewport:{width:w,height:w<500?844:900},storageState:own});
  await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  const p=await c.newPage(); const errs=[]; p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,70));});
  await p.goto(`${B}/ar/pos`,{waitUntil:"networkidle"});
  await p.waitForTimeout(1500);
  const m=await p.evaluate(()=>{
    const tiles=[...document.querySelectorAll('[data-testid^="pos-product-"]')];
    const prices=tiles.map(t=>t.querySelector("span:last-child")?.textContent||"");
    const order=[...document.querySelectorAll("aside, [data-testid='pos-cart']")][0];
    return {ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
      tiles:tiles.length, zeroPriced:prices.filter(x=>/0\.00/.test(x)).length,
      outOfStock:[...document.querySelectorAll('[data-testid^="pos-stock-"]')].filter(e=>/غير متوفر|نافد/.test(e.textContent)).length,
      branch:(document.body.innerText.match(/فرع [^\n·]+/)||[])[0]||null,
      orderPaneWidth:order?Math.round(order.getBoundingClientRect().width):0};});
  log(`${w}-${th}`,{...m,errors:errs.length});
  await p.screenshot({path:`/downloads/shots/posr-${w}-${th}.png`,fullPage:w<500});
  await c.close();
}
await b.close();
