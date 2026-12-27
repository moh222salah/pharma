const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const click=(p,s)=>p.evaluate((x)=>{const e=document.querySelector(x); if(!e) return false; e.click(); return true;},s);
(async()=>{
  const b=await chromium.launch();
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(20000);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded'}); await p.waitForTimeout(3000);
  await p.evaluate(()=>window.dispatchEvent(new Event('pharma:unsent')));
  await p.waitForTimeout(1500);
  const txt=await p.evaluate(()=>{const d=[...document.querySelectorAll('[role="dialog"], div')].find(x=>/لم تُسجّل|لم تسجل|إعادة المحاولة|reason|ميفورتيس/.test(x.innerText||'') && x.innerText.length<600); return d?d.innerText.replace(/\n+/g,' | ').slice(0,600):document.body.innerText.slice(0,400);});
  await p.screenshot({path:'/downloads/shots/FIVE-controlled-390-ar.png'});
  console.log(JSON.stringify({sheet:txt}));
  await b.close();
})();
