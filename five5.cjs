const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-pharm','utf8').trim();
(async()=>{
  const b=await chromium.launch(); const errs=[];
  const c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(20000);
  p.on('pageerror',e=>errs.push(e.message));
  await p.goto('http://localhost:3100/ar/controlled',{waitUntil:'domcontentloaded'}); await p.waitForTimeout(3000);
  const info=await p.evaluate(()=>({
    url:location.pathname,
    rows:[...document.querySelectorAll('tbody tr')].map(tr=>tr.innerText.replace(/\s+/g,' ').slice(0,140)).slice(0,4),
    body:document.body.innerText.replace(/\s+/g,' ').slice(0,300)
  }));
  await p.screenshot({path:'/downloads/shots/FIVE-register-1440-ar.png'});
  console.log(JSON.stringify(info).slice(0,900));
  console.log('ERRORS',JSON.stringify(errs.slice(0,3)));
  await b.close();
})();
