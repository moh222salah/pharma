const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
(async()=>{
  const b=await chromium.launch();
  const c=await b.newContext({viewport:{width:390,height:844},locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(15000);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded'}); await p.waitForTimeout(3500);
  const info=await p.evaluate(()=>({
    url:location.pathname,
    inputs:[...document.querySelectorAll('input')].map(i=>({type:i.type,ph:i.placeholder,test:i.getAttribute('data-testid')})).slice(0,8),
    tiles:document.querySelectorAll('[data-testid^="pos-product-"]').length,
    body:document.body.innerText.slice(0,160).replace(/\s+/g,' ')
  }));
  console.log(JSON.stringify(info));
  await p.screenshot({path:'/tmp/dbg5.png'});
  await b.close();
})();
