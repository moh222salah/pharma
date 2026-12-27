const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
(async()=>{
  const b=await chromium.launch(); const out={};
  for (const [w,h] of [[1440,900],[1280,800],[1680,1050]]) {
    const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,locale:'ar-EG'});
    await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
    const p=await c.newPage(); p.setDefaultTimeout(9000);
    await p.goto('http://localhost:3100/ar/settings',{waitUntil:'networkidle'}); await p.waitForTimeout(1200);
    out[w+'x'+h]=await p.evaluate(()=>{
      const nav=document.querySelector('aside.side .side-scroll'); const set=document.querySelector('[data-testid="nav-settings"]');
      const sb=set.getBoundingClientRect();
      return {client:nav.clientHeight, scroll:nav.scrollHeight, over:nav.scrollHeight-nav.clientHeight,
              settingsTop:Math.round(sb.top), settingsBottom:Math.round(sb.bottom), vh:innerHeight,
              fits: nav.scrollHeight<=nav.clientHeight && sb.bottom<=innerHeight && sb.top>=0,
              rowH:Math.round(document.querySelector('aside.side .nav-link').getBoundingClientRect().height)};
    });
    if(w===1440){ await p.screenshot({path:'/downloads/shots/P8-settings-1440.png'}); }
    await c.close();
  }
  console.log(JSON.stringify(out,null,1)); await b.close();
})();
