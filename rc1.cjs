const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
(async()=>{
  const b=await chromium.launch(); const out={};
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(20000);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(3500);
  await p.locator('[data-testid^="pos-product-"]').nth(0).evaluate(el=>el.click()); await p.waitForTimeout(400);
  await p.locator('[data-testid="pos-pay-open"]').evaluate(el=>el.click()); await p.waitForTimeout(800);
  const paid=await p.$('[data-testid="pos-paid"]'); if(paid) await paid.fill('1000');
  await p.locator('[data-testid="pos-complete"]').evaluate(el=>el.click()); await p.waitForTimeout(2500);
  out.receiptName = await p.evaluate(()=>document.querySelector('.rc-name')?.textContent);
  out.hasSeed = (await p.evaluate(()=>document.body.innerText)).includes('صيدلية');
  await p.screenshot({path:'/downloads/shots/PD-receipt-390.png'});
  console.log(JSON.stringify(out,null,1)); await b.close();
})();
