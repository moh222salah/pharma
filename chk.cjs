const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
(async()=>{
  const b=await chromium.launch(); const c=await b.newContext({viewport:{width:390,height:844},locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(15000);
  const r = await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'});
  console.log('status', r.status(), 'url', p.url());
  await p.waitForTimeout(3000);
  const t = await p.evaluate(()=>document.body.innerText.slice(0,300).replace(/\n/g,' | '));
  console.log('text:', t);
  console.log('tiles:', await p.locator('[data-testid^="pos-product-"]').count());
  await p.screenshot({path:'/downloads/shots/OFF-chk.png'});
  await b.close();
})();
