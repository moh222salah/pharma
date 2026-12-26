const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{
  const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
  const b=await chromium.launch(); const out={};
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(9000); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1800);
  out.band=await p.evaluate(()=>{
    const g=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return {t:e.textContent.trim(),w:Math.round(b.width),x:Math.round(b.x),y:Math.round(b.y)};};
    const inp=document.querySelector('[data-testid="pos-search"]');
    const ib=inp?inp.getBoundingClientRect():null;
    return {shop:g('[data-testid="pos-shop-name"]'), branch:g('.phx-status-text'), shift:g('.phx-shiftline'),
            phoneName:g('[data-testid="header-shop-name-phone"]'), searchW:ib?Math.round(ib.width):null};
  });
  await p.screenshot({path:'/downloads/shots/SHOP2-empty-390.png'});
  out.errs=errs.slice(0,2);
  console.log(JSON.stringify(out,null,1));
  await b.close();
})();
