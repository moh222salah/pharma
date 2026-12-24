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
const ctx=await br.newContext({viewport:{width:1440,height:900},locale:"ar-EG"});
await ctx.addInitScript(()=>localStorage.setItem("pharma-theme","dark"));
const p=await login(ctx);
await p.goto(B+"/ar/pos"); await p.waitForSelector('[data-testid^="pos-product-"]',{timeout:30000});
// open a shift if the pane offers one
if (await p.$('[data-testid="pos-shift-notice"]')) {
  await p.click('[data-testid="pos-shift-notice"]'); await p.waitForTimeout(300);
  await p.click('[data-testid="pos-open-shift"]').catch(async()=>{ await p.click('button:has-text("فتح وردية")'); });
  await p.waitForTimeout(1500);
}
for (const i of [0,1,2]) { await p.locator('[data-testid^="pos-product-"]').nth(i).click(); }
await p.waitForTimeout(500);
await p.click('[data-testid="pos-pay-open"]');
await p.waitForTimeout(600);
out.methods=await p.evaluate(()=>[...document.querySelectorAll('[data-testid^="pos-pay-"]')].map(e=>e.getAttribute("data-testid")).filter(x=>!x.includes("open")));
out.quicks=await p.evaluate(()=>[...document.querySelectorAll('[data-testid^="pos-quick-"]')].map(e=>e.textContent.trim()));
out.confirmDisabledBefore=await p.getAttribute('[data-testid="pos-complete"]',"disabled").then(v=>v!==null).catch(()=>null);
await p.screenshot({path:"/downloads/shots/R3-pay-cash-1440-dark.png"});
// card: reference required
await p.click('[data-testid="pos-pay-card"]'); await p.waitForTimeout(300);
out.cardConfirmDisabled=await p.evaluate(()=>document.querySelector('[data-testid="pos-complete"]').disabled);
await p.fill('[data-testid="pos-ref"]',"AUTH-88213"); await p.waitForTimeout(300);
out.cardConfirmEnabled=await p.evaluate(()=>!document.querySelector('[data-testid="pos-complete"]').disabled);
await p.screenshot({path:"/downloads/shots/R3-pay-card-1440-dark.png"});
await p.click('[data-testid="pos-pay-cash"]'); await p.waitForTimeout(200);
await p.click('[data-testid="pos-quick-exact"]'); await p.waitForTimeout(300);
out.changeText=await p.textContent('[data-testid="pos-change"]');
await p.click('[data-testid="pos-complete"]'); await p.waitForTimeout(2500);
out.receipt=await p.evaluate(()=>{
  const r=document.querySelector('[data-testid="receipt"]');
  if(!r) return null;
  return {text:r.innerText.slice(0,400), barcode:!!r.querySelector(".rc-barcode img"), grand:r.querySelector(".rc-grand")?.innerText};
});
await p.screenshot({path:"/downloads/shots/R3-receipt-1440-dark.png"});
// the printed document, at 80mm and at A4
const pdf80="/downloads/receipt-80mm.pdf", pdfA4="/downloads/receipt-a4.pdf";
await p.emulateMedia({media:"print"});
await p.pdf({path:pdf80,width:"80mm",height:"200mm",printBackground:true,pageRanges:"1"});
await p.pdf({path:pdfA4,format:"A4",printBackground:true,pageRanges:"1"});
await p.emulateMedia({media:"screen"});
out.pdfs=[pdf80,pdfA4];
// retire the test sale through the app's own returns route
if (await p.$('[data-testid="return-last"]')) {
  await p.click('[data-testid="return-last"]'); await p.waitForTimeout(1500);
  out.returned=true;
}
await ctx.close(); await br.close();
console.log(JSON.stringify(out,null,1));
