const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const B='http://localhost:3100';
(async()=>{
  const b=await chromium.launch(); const out={steps:[],errs:[]};
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(20000);
  p.on('pageerror',e=>out.errs.push('pageerror: '+e.message.slice(0,120)));
  await p.goto(B+'/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(4000);
  await p.locator('[data-testid^="pos-product-"]').nth(0).evaluate(el=>el.click()); await p.waitForTimeout(300);
  await p.locator('[data-testid^="pos-product-"]').nth(1).evaluate(el=>el.click()); await p.waitForTimeout(500);
  // open a shift while still online
  await p.locator('[data-testid="pos-pay-open"]').evaluate(el=>el.click()); await p.waitForTimeout(900);
  const oc = await p.$('[data-testid="pos-opening-cash-inline"]');
  if (oc) {
    await oc.fill('200');
    await p.locator('[data-testid="pos-open-shift-inline"]').evaluate(el=>el.click());
    await p.waitForTimeout(2500);
    out.steps.push({step:'shift-opened-online', ok:true});
  } else out.steps.push({step:'shift-already-open'});
  const close = await p.$('[data-testid="pos-pay-close"], [data-testid="pos-cart-close"]');
  if (close) await close.evaluate(el=>el.click()); else await p.keyboard.press('Escape');
  await p.waitForTimeout(800);
  // GO OFFLINE and ring the sale
  await c.setOffline(true); await p.waitForTimeout(1000);
  out.steps.push({step:'offline', online: await p.evaluate(()=>navigator.onLine)});
  await p.locator('[data-testid="pos-pay-open"]').evaluate(el=>el.click()); await p.waitForTimeout(900);
  const paid = await p.$('[data-testid="pos-paid"]'); if (paid) await paid.fill('1000');
  await p.waitForTimeout(300);
  await p.screenshot({path:'/downloads/shots/PC-offline-pay-390.png'});
  await p.locator('[data-testid="pos-complete"]').evaluate(el=>el.click());
  await p.waitForTimeout(3500);
  const txt = await p.evaluate(()=>document.body.innerText);
  out.steps.push({step:'sale-offline', receipt: !!(await p.$('[data-testid="receipt-card"]')),
                  offlineWords: (txt.match(/بدون إنترنت|هيتبعت|مستنية|اتحفظ|أوفلاين|في الانتظار|مش متزامن|هيتزامن/g)||[]).slice(0,6),
                  receiptText: (await p.$('[data-testid="receipt-card"]')) ? txt.slice(0,200) : null});
  await p.screenshot({path:'/downloads/shots/PC-offline-sale-390.png'});
  await p.reload({waitUntil:'domcontentloaded'}).catch(e=>out.errs.push('reload: '+e.message.slice(0,80)));
  await p.waitForTimeout(4000);
  out.steps.push({step:'offline-reload', shell: !!(await p.$('.dock')), text:(await p.evaluate(()=>document.body.innerText)).slice(0,90).replace(/\n/g,' | ')});
  await p.screenshot({path:'/downloads/shots/PC-offline-reload-390.png'});
  await c.setOffline(false); await p.waitForTimeout(1500);
  await p.evaluate(()=>window.dispatchEvent(new Event('online')));
  await p.waitForTimeout(10000);
  out.steps.push({step:'back-online', badge:(await p.evaluate(()=>document.body.innerText)).match(/كل حاجة اتبعتت|مستني|مرفوض|بيتبعت|متزامن/g)});
  await p.screenshot({path:'/downloads/shots/PC-online-synced-390.png'});
  console.log(JSON.stringify(out,null,1)); await b.close();
})();
