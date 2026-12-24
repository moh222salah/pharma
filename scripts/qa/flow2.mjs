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
  for (const i of [0,1]) { await p.locator('[data-testid^="pos-product-"]').nth(i).click(); }
  if (w>=1024) { await p.click('[data-testid="pos-pay-open"]'); }
  else { await p.click('[data-testid="pos-open-cart"]'); await p.waitForTimeout(500); await p.click('[data-testid="pos-pay-open-mobile"]'); }
  await p.waitForTimeout(700);
  await p.screenshot({path:`/downloads/shots/R3-pay-${w}-${th}.png`});
  const has = await p.$('[data-testid="pos-pay-sheet"]');
  if (!has) { out[`${w}-${th}`]={sheet:false}; await ctx.close(); return; }
  await p.click('[data-testid="pos-pay-cash"]'); await p.click('[data-testid="pos-quick-exact"]');
  await p.waitForTimeout(300);
  await p.click('[data-testid="pos-complete"]'); await p.waitForTimeout(2500);
  await p.screenshot({path:`/downloads/shots/R3-receipt-${w}-${th}.png`});
  const info = await p.evaluate(()=>{
    const r=document.querySelector('[data-testid="receipt"]');
    return {receipt:!!r, barcode:!!(r&&r.querySelector(".rc-barcode img")),
      ovf: document.documentElement.scrollWidth-document.documentElement.clientWidth};
  });
  out[`${w}-${th}`]={sheet:true, ...info};
  if (w===1440 && th==="dark") {
    await p.emulateMedia({media:"print"});
    await p.pdf({path:"/downloads/receipt-80mm.pdf",width:"80mm",height:"220mm",printBackground:true});
    await p.pdf({path:"/downloads/receipt-a4.pdf",format:"A4",printBackground:true});
    await p.emulateMedia({media:"screen"});
  }
  if (await p.$('[data-testid="return-last"]')) { await p.click('[data-testid="return-last"]'); await p.waitForTimeout(1200); out[`${w}-${th}`].returned=true; }
  await ctx.close();
}
const only=(process.env.ONLY||"").split(",").filter(Boolean);
for (const [w,h] of [[393,852],[1440,900]]) for (const th of ["dark","light"]) if(!only.length||only.includes(`${w}-${th}`)) await run(w,h,th);
await br.close();
console.log(JSON.stringify(out,null,1));
