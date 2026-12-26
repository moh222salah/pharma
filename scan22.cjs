const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{
  const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
  const b=await chromium.launch();
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(8000);
  await p.goto('http://localhost:3100/ar/products',{waitUntil:'networkidle'}); await p.waitForTimeout(1000);
  await p.locator('body').click({position:{x:5,y:400}}).catch(()=>{});
  await p.keyboard.type('62240009387069',{delay:25});
  await p.waitForTimeout(600);
  const out={};
  out.suspect=await p.evaluate(()=>document.querySelector('[data-testid="products-scan-suspect"]')?.innerText?.replace(/\n+/g,' | ')??null);
  out.buttons=await p.evaluate(()=>[...document.querySelectorAll('[data-testid^="scan-suspect"]')].map(e=>e.getAttribute('data-testid')));
  await p.screenshot({path:'/downloads/shots/SCAN21-refused-390.png'});
  console.log(JSON.stringify(out,null,1));
  await b.close();
})();
