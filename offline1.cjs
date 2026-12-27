const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const B='http://localhost:3100';
(async()=>{
  const b=await chromium.launch(); const out={steps:[],errs:[]};
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(20000);
  p.on('pageerror',e=>out.errs.push('pageerror: '+e.message.slice(0,120)));
  // 1. first load: let the service worker install and the catalogue cache
  await p.goto(B+'/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(4000);
  out.steps.push({step:'loaded', sw: await p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration(); return !!r;})});
  // 2. open a shift if the till asks for one
  const shiftBtn = await p.$('[data-testid="pos-shift-open"]');
  if (shiftBtn) {
    await shiftBtn.evaluate(el=>el.click()); await p.waitForTimeout(800);
    const opening = await p.$('[data-testid="pos-opening-cash"], input[inputmode="decimal"]');
    if (opening) { await opening.fill('200'); }
    const confirm = await p.$('[data-testid="pos-shift-confirm"], [data-testid="pos-shift-start"]');
    if (confirm) { await confirm.evaluate(el=>el.click()); await p.waitForTimeout(1500); }
    out.steps.push({step:'shift', opened:true});
  } else out.steps.push({step:'shift', alreadyOpen:true});
  // 3. two items in the basket
  await p.locator('[data-testid^="pos-product-"]').nth(0).evaluate(el=>el.click()); await p.waitForTimeout(400);
  await p.locator('[data-testid^="pos-product-"]').nth(1).evaluate(el=>el.click()); await p.waitForTimeout(600);
  out.steps.push({step:'basket', count: await p.evaluate(()=>document.querySelector('[data-testid="pos-float-count"]')?.textContent)});
  // 4. GO OFFLINE
  await c.setOffline(true); await p.waitForTimeout(1200);
  out.steps.push({step:'offline', online: await p.evaluate(()=>navigator.onLine)});
  // 5. ring the sale while offline
  await p.locator('[data-testid="pos-pay-open"]').evaluate(el=>el.click()); await p.waitForTimeout(900);
  const paid = await p.$('[data-testid="pos-paid"]'); if (paid) await paid.fill('1000');
  await p.waitForTimeout(400);
  await p.screenshot({path:'/downloads/shots/PC-offline-pay-390.png'});
  const done = await p.$('[data-testid="pos-complete"]');
  if (done) await done.evaluate(el=>el.click());
  await p.waitForTimeout(3000);
  out.steps.push({step:'sale-offline', receipt: !!(await p.$('[data-testid="receipt-card"]')), body: (await p.evaluate(()=>document.body.innerText)).match(/بدون|مستني|اتحفظ|أوفلاين|منتظر|هيتبعت|اتسجل/g)});
  await p.screenshot({path:'/downloads/shots/PC-offline-sale-390.png'});
  // 6. reload while still offline: the app must still open
  await p.reload({waitUntil:'domcontentloaded'}).catch(e=>out.errs.push('reload: '+e.message.slice(0,80)));
  await p.waitForTimeout(3500);
  out.steps.push({step:'offline-reload', url:p.url(), title:await p.title(), shell: !!(await p.$('.dock')), body:(await p.evaluate(()=>document.body.innerText)).slice(0,80)});
  await p.screenshot({path:'/downloads/shots/PC-offline-reload-390.png'});
  // 7. back online: the queued sale must leave the device
  await c.setOffline(false); await p.waitForTimeout(1000);
  await p.evaluate(()=>window.dispatchEvent(new Event('online')));
  await p.waitForTimeout(9000);
  out.steps.push({step:'back-online', badge: await p.evaluate(()=>document.body.innerText.match(/كل حاجة اتبعتت|مستني|مرفوض|بيتبعت|متزامن/g))});
  await p.screenshot({path:'/downloads/shots/PC-online-synced-390.png'});
  console.log(JSON.stringify(out,null,1)); await b.close();
})();
