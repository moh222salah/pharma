const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{
  const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
  const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture=/tmp/feed-clean.y4m']});
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG',permissions:['camera']});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(8000); const errs=[];
  p.on('pageerror',e=>errs.push(e.message));
  const out={};
  const go=async()=>{await p.goto('http://localhost:3100/ar/products',{waitUntil:'networkidle'});await p.waitForTimeout(1000);};
  const scan=async(code)=>{
    await p.locator('[data-testid="products-scan-open"]').evaluate(el=>el.click());await p.waitForTimeout(900);
    await p.locator('[data-testid="scan-manual-open"]').evaluate(el=>el.click());await p.waitForTimeout(300);
    await p.fill('[data-testid="scan-manual-input"]',code);
    await p.locator('[data-testid="scan-manual-send"]').evaluate(el=>el.click());await p.waitForTimeout(1200);
  };
  // idle sheet: controls must not include a dead torch
  await go();
  await p.locator('[data-testid="products-scan-open"]').evaluate(el=>el.click()); await p.waitForTimeout(1500);
  out.controls=await p.evaluate(()=>[...document.querySelectorAll('[data-testid^="scan-torch"],[data-testid="scan-switch"],[data-testid="scan-continuous"]')].map(e=>e.getAttribute('data-testid')));
  await p.screenshot({path:'/downloads/shots/SCAN19-sheet-390.png'});
  await p.locator('[data-testid="scan-close"]').evaluate(el=>el.click()); await p.waitForTimeout(600);
  // known item opens its sheet
  await scan('6224000738884');
  out.sheet=await p.evaluate(()=>document.querySelector('[data-testid="scan-item-sheet"]')?.innerText?.replace(/\n+/g,' | ')??null);
  await p.screenshot({path:'/downloads/shots/SCAN20-item-390.png'});
  await p.locator('[data-testid="scan-item-close"]').evaluate(el=>el.click()); await p.waitForTimeout(400);
  // bad read: only two ways forward, no bypass
  await go(); await scan('62240009387069');
  out.suspectButtons=await p.evaluate(()=>[...document.querySelectorAll('[data-testid^="scan-suspect"]')].map(e=>e.getAttribute('data-testid')));
  out.suspectText=await p.evaluate(()=>document.querySelector('[data-testid="products-scan-suspect"]')?.innerText?.replace(/\n+/g,' | ')??null);
  await p.screenshot({path:'/downloads/shots/SCAN21-refused-390.png'});
  out.errs=errs.slice(0,3);
  console.log(JSON.stringify(out,null,1));
  await b.close();
})();
