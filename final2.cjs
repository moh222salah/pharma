const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
(async()=>{
  const b=await chromium.launch(); const out={};
  const c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(9000); const errs=[];
  p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,140));});
  p.on('pageerror',e=>errs.push('pageerror: '+e.message.slice(0,140)));
  await p.goto('http://localhost:3100/ar/settings',{waitUntil:'networkidle'}); await p.waitForTimeout(1400);
  out.settings=await p.evaluate(()=>{
    const rows=[...document.querySelectorAll('aside.side .nav-link')].map(e=>e.getAttribute('data-testid')||e.textContent.trim());
    const labels=[...document.querySelectorAll('aside.side .side-group')].map(e=>e.textContent.trim());
    const wa=document.querySelector('.wa-float'); const waVis=wa?getComputedStyle(wa).display:null;
    const nav=document.querySelector('aside.side .side-scroll');
    return {labels, adminLabels:labels.filter(x=>x==='الإدارة').length, lastThree:rows.slice(-3), total:rows.length,
            waDisplay:waVis, navOver:nav.scrollHeight-nav.clientHeight,
            settingsIsLast: rows[rows.length-1]==='nav-settings'};
  });
  await p.screenshot({path:'/downloads/shots/PA-settings-1440.png'});
  await c.close();
  // till at 1440: float must be visible there
  const c2=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'ar-EG'});
  await c2.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p2=await c2.newPage(); p2.setDefaultTimeout(9000);
  await p2.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p2.waitForTimeout(1200);
  out.till=await p2.evaluate(()=>{const wa=document.querySelector('.wa-float'); return wa?{display:getComputedStyle(wa).display, bottom:Math.round(wa.getBoundingClientRect().bottom)}:null;});
  await c2.close();
  out.errs=errs; console.log(JSON.stringify(out,null,1)); await b.close();
})();
