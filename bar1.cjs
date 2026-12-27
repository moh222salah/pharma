const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
(async()=>{
  const b=await chromium.launch();
  const c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(15000);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1600);
  await p.locator('[data-testid^="pos-product-"]').nth(0).evaluate(el=>el.click()); await p.waitForTimeout(500);
  const r=await p.evaluate(()=>{const b=document.querySelector('[data-testid="pos-cart-bar"]').getBoundingClientRect(); const rail=document.querySelector('aside.side').getBoundingClientRect(); return {x:Math.round(b.x),right:Math.round(b.right),w:Math.round(b.width),railLeft:Math.round(rail.left),bottom:Math.round(b.bottom),h:Math.round(b.height)};});
  console.log(JSON.stringify(r));
  await p.screenshot({path:'/downloads/shots/PI-bar-1440.png',clip:{x:0,y:760,width:1440,height:140}});
  await b.close();
})();
