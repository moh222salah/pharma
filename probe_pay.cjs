const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-prod','utf8').trim();
const click=(p,s)=>p.evaluate((x)=>{const e=document.querySelector(x); if(!e) return false; e.click(); return true;},s);
(async()=>{
  const b=await chromium.launch();
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'pharma-phi-three.vercel.app',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(20000);
  await p.goto('https://pharma-phi-three.vercel.app/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(2000);
  await click(p,'[data-testid^="pos-product-"]'); await p.waitForTimeout(400);
  await click(p,'.dock-cart-tile'); await p.waitForTimeout(800);
  await click(p,'[data-testid="pos-pay-open"]'); await p.waitForTimeout(1200);
  const out=await p.evaluate(()=>{
    const f=document.querySelector('[data-testid="pos-paid"]');
    const body=f.closest('.overflow-y-auto');
    const shift=document.querySelector('[data-testid="pos-shift-inline"]');
    const tile=[...document.querySelectorAll('button')].find(b=>/^(كاش|Cash)$/.test(b.textContent.trim()));
    const R=el=>{if(!el)return null;const r=el.getBoundingClientRect();return {t:Math.round(r.top),b:Math.round(r.bottom),h:Math.round(r.height)};};
    return {shift:R(shift), body:R(body), bodyScrollTop:Math.round(body.scrollTop), tile:R(tile),
      tileParentIsBody: !!(tile && body && body.contains(tile)), shiftInBody: !!(shift && body && body.contains(shift)),
      bodyCS:getComputedStyle(body).overflowY};
  });
  console.log(JSON.stringify(out));
  await b.close();
})();
