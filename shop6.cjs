const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{
  const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
  const b=await chromium.launch(); const out={};
  for (const [w,h,tag] of [[390,844,'390'],[1440,900,'1440']]) {
    const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,locale:'ar-EG'});
    await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
    const p=await c.newPage(); p.setDefaultTimeout(9000); const errs=[];
    p.on('pageerror',e=>errs.push(e.message));
    await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1700);
    out[tag]=await p.evaluate(()=>{
      const g=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return {w:Math.round(b.width),h:Math.round(b.height),y:Math.round(b.y)};};
      const firstCard=document.querySelector('[data-testid^="pos-product-"]');
      return {branchLine:document.querySelectorAll('.phx-status').length,
              hero:g('.phx'), search:g('.phx-search'), scan:g('.phx-scan'),
              firstCardY: firstCard?Math.round(firstCard.getBoundingClientRect().y):null,
              shop:document.querySelector('[data-testid="pos-shop-name"]')?.textContent??null,
              shiftLine:document.querySelector('.phx-shiftline')?.textContent??null};
    });
    await p.screenshot({path:`/downloads/shots/P5-hero-${tag}.png`});
    out['errs'+tag]=errs.slice(0,2);
    await c.close();
  }
  console.log(JSON.stringify(out,null,1)); await b.close();
})();
