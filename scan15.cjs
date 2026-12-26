const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{
  const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
  const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture=/tmp/feed-clean.y4m']});
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG',permissions:['camera']});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); const errs=[];
  p.on('console',m=>{if(m.type()==='error')errs.push(m.text())}); p.on('pageerror',e=>errs.push('PE '+e.message));
  p.setDefaultTimeout(4000);
  await p.goto('http://localhost:3100/ar/products',{waitUntil:'networkidle'}); await p.waitForTimeout(1000);
  await p.locator('[data-testid="products-scan-open"]').evaluate(el=>el.click());
  await p.waitForTimeout(2000);
  const info=await p.evaluate(()=>{const v=document.querySelector('[data-testid="scan-video"]');return {ready:v?.readyState,w:v?.videoWidth,h:v?.videoHeight};});
  let got=null;
  for(let i=0;i<24;i++){
    await p.waitForTimeout(400);
    const t=await p.evaluate(()=>document.querySelector('[data-testid="scan-read"]')?.textContent??null);
    if(t){got=t;break;}
  }
  console.log(JSON.stringify({info,got,errs:errs.slice(0,3)}));
  await p.screenshot({path:'/downloads/shots/SCAN17-read-390.png'});
  await b.close();
})();
