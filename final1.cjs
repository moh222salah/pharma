const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
(async()=>{
  const b=await chromium.launch(); const out={};
  // 390: end of scroll — last card must clear the dock and the floating icon
  let c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  let p=await c.newPage(); p.setDefaultTimeout(9000);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1400);
  await p.evaluate(()=>window.scrollTo(0,document.body.scrollHeight)); await p.waitForTimeout(900);
  out.end390=await p.evaluate(()=>{
    const cards=[...document.querySelectorAll('[data-testid^="pos-product-"]')];
    const last=cards[cards.length-1].getBoundingClientRect();
    const dock=document.querySelector('.dock').getBoundingClientRect();
    const wa=document.querySelector('.wa-float').getBoundingClientRect();
    const more=document.querySelector('[data-testid="pos-show-more"]');
    return {lastCardBottom:Math.round(last.bottom), dockTop:Math.round(dock.top), waTop:Math.round(wa.top),
            showMoreBottom: more?Math.round(more.getBoundingClientRect().bottom):null,
            clear: Math.round(last.bottom) <= Math.round(wa.top)};
  });
  await p.screenshot({path:'/downloads/shots/P9-pos-390-end.png'});
  await c.close();
  // 1440 settings: one الإدارة label, settings last, DataPanel present
  c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  p=await c.newPage(); p.setDefaultTimeout(9000); const errs=[];
  p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,140));});
  p.on('pageerror',e=>errs.push('pageerror: '+e.message.slice(0,140)));
  await p.goto('http://localhost:3100/ar/settings',{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
  out.settings=await p.evaluate(()=>{
    const labels=[...document.querySelectorAll('aside.side .side-group')].map(e=>e.textContent.trim());
    const nav=document.querySelector('aside.side .side-scroll');
    const set=document.querySelector('[data-testid="nav-settings"]').getBoundingClientRect();
    return {labels, adminCount:labels.filter(x=>x==='الإدارة').length,
            settingsLast: document.querySelectorAll('aside.side .nav-link[data-group]') && [...document.querySelectorAll('aside.side .nav-link')].pop().getAttribute('data-testid'),
            settingsBottom:Math.round(set.bottom), fits: nav.scrollHeight<=nav.clientHeight && set.bottom<=innerHeight,
            dataPanel: !!document.querySelector('[data-testid="data-panel"]'),
            syncState: (document.querySelector('[data-testid="data-sync-state"]')||{}).textContent,
            device: (document.querySelector('[data-testid="data-device"]')||{}).textContent,
            storage: (document.querySelector('[data-testid="data-storage"]')||{}).textContent};
  });
  // the backup download: fetch it in-page so the session cookie rides along
  out.backup=await p.evaluate(async()=>{
    const r=await fetch('/api/export/backup');
    const txt=await r.text();
    let j=null; try{j=JSON.parse(txt);}catch{}
    return {status:r.status, bytes:txt.length, counts:j?j.counts:null, truncated:j?j.truncated:null,
            usersHasHash: txt.includes('password_hash')||txt.includes('password')};
  });
  await p.screenshot({path:'/downloads/shots/P9-settings-1440.png'});
  out.errs=errs;
  await c.close(); await b.close();
  console.log(JSON.stringify(out,null,1));
})();
