const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const click=(p,s)=>p.evaluate((x)=>{const e=document.querySelector(x); if(!e) return false; e.click(); return true;},s);
(async()=>{
  const b=await chromium.launch(); const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(20000);
  const errs=[]; p.on('pageerror',e=>errs.push(e.message.slice(0,100)));
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(2500);
  // two lines in the basket, then the cart line frame
  await click(p,'[data-testid^="pos-product-"]'); await p.waitForTimeout(300);
  await p.evaluate(()=>{const els=document.querySelectorAll('[data-testid^="pos-product-"]'); if(els[1]) els[1].click();});
  await p.waitForTimeout(400);
  await click(p,'.dock-cart-tile'); await p.waitForTimeout(900);
  await p.screenshot({path:'/downloads/shots/NOW-cart-line-390.png'});
  const lines = await p.evaluate(()=>document.querySelectorAll('[data-testid^="pos-line-"], .cart-line').length);
  // pay and capture the receipt card
  await click(p,'[data-testid="pos-pay-open"]'); await p.waitForTimeout(900);
  const paid = await p.$('[data-testid="pos-paid"]'); if (paid) { await paid.fill('1000'); }
  await p.waitForTimeout(300);
  await p.screenshot({path:'/downloads/shots/NOW-pay-window-390.png'});
  await click(p,'[data-testid="pos-complete"]'); await p.waitForTimeout(3500);
  const receipt = await p.$('[data-testid="receipt-card"]');
  if (receipt) await receipt.screenshot({path:'/downloads/shots/NOW-receipt-card-390.png'});
  await p.screenshot({path:'/downloads/shots/NOW-after-sale-390.png'});
  const txt = await p.evaluate(()=>document.body.innerText);
  console.log(JSON.stringify({cartLines: lines, receipt: !!receipt, errs, tail: txt.slice(-400).replace(/\n/g,' | ')}));
  await b.close();
})();
