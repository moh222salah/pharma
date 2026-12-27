const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
(async()=>{
  const b=await chromium.launch(); const out={};
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(20000);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(3500);
  // A. offline sale: the queued line must appear
  await p.locator('[data-testid^="pos-product-"]').nth(0).evaluate(el=>el.click()); await p.waitForTimeout(300);
  await c.setOffline(true); await p.waitForTimeout(900);
  await p.locator('[data-testid="pos-pay-open"]').evaluate(el=>el.click()); await p.waitForTimeout(800);
  const paid=await p.$('[data-testid="pos-paid"]'); if(paid) await paid.fill('1000');
  await p.locator('[data-testid="pos-complete"]').evaluate(el=>el.click()); await p.waitForTimeout(2500);
  out.offline={queuedLine: !!(await p.$('[data-testid="receipt-queued"]')),
               text: await p.evaluate(()=>document.querySelector('[data-testid="receipt-queued"]')?.textContent?.trim()),
               header: await p.evaluate(()=>document.querySelector('.rc-name')?.textContent)};
  await p.screenshot({path:'/downloads/shots/PE-receipt-queued-390.png'});
  await c.setOffline(false); await p.waitForTimeout(1500);
  await p.evaluate(()=>window.dispatchEvent(new Event('online'))); await p.waitForTimeout(8000);
  await p.locator('[data-testid="receipt-close"]').evaluate(el=>el.click()).catch(()=>{});
  await p.waitForTimeout(800);
  // B. online sale: the queued line must NOT appear
  await p.locator('[data-testid^="pos-product-"]').nth(1).evaluate(el=>el.click()); await p.waitForTimeout(400);
  await p.locator('[data-testid="pos-pay-open"]').evaluate(el=>el.click()); await p.waitForTimeout(800);
  const paid2=await p.$('[data-testid="pos-paid"]'); if(paid2) await paid2.fill('1000');
  await p.locator('[data-testid="pos-complete"]').evaluate(el=>el.click()); await p.waitForTimeout(4000);
  out.online={queuedLine: !!(await p.$('[data-testid="receipt-queued"]')), receipt: !!(await p.$('[data-testid="receipt-card"]')),
              header: await p.evaluate(()=>document.querySelector('.rc-name')?.textContent)};
  await p.screenshot({path:'/downloads/shots/PE-receipt-synced-390.png'});
  console.log(JSON.stringify(out,null,1)); await b.close();
})();
