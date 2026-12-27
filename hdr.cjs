const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
(async()=>{
  const b=await chromium.launch();
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(15000);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
  const out=await p.evaluate(()=>{
    const els=[...document.querySelectorAll('.phone-icon')];
    return {count:els.length, items:els.map(e=>{const b=e.getBoundingClientRect(); const cs=getComputedStyle(e); return {id:e.getAttribute('data-testid'), w:Math.round(b.width), h:Math.round(b.height), bg:cs.backgroundColor, visible:cs.display!=='none'};})};
  });
  console.log(JSON.stringify(out,null,1));
  await p.screenshot({path:'/downloads/shots/PG-head-390.png',clip:{x:0,y:0,width:390,height:70}});
  await b.close();
})();
