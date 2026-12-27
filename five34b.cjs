const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const click=(p,s)=>p.evaluate((x)=>{const e=document.querySelector(x); if(!e) return false; e.click(); return true;},s);
const toast=p=>p.evaluate(()=>{const t=document.querySelector('[role="status"]'); return t?t.textContent.trim():null;});
(async()=>{
  const b=await chromium.launch();
  const mk=async()=>{const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,locale:'ar-EG'});
    await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
    const p=await c.newPage(); p.setDefaultTimeout(20000);
    await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded'}); await p.waitForTimeout(3000); return {c,p};};
  { const {c,p}=await mk();
    await p.fill('[data-testid="pos-search"]','ماكسيبيمي'); await p.waitForTimeout(1400);
    await p.evaluate(()=>document.querySelector('[data-testid^="pos-product-"]').click());
    await p.waitForTimeout(250); const t=await toast(p);
    await p.screenshot({path:'/downloads/shots/FIX-expired-390-ar.png'});
    console.log('EXPIRED', JSON.stringify({toast:t})); await c.close(); }
  { const {c,p}=await mk();
    await p.fill('[data-testid="pos-search"]','ميفورتيس'); await p.waitForTimeout(1400);
    await p.evaluate(()=>document.querySelector('[data-testid^="pos-product-"]').click()); await p.waitForTimeout(500);
    await click(p,'.dock-cart-tile'); await p.waitForTimeout(700);
    await click(p,'[data-testid="pos-pay-open"]'); await p.waitForTimeout(700);
    await click(p,'[data-testid="pos-complete"]'); await p.waitForTimeout(2800);
    await p.evaluate(()=>window.dispatchEvent(new Event('pharma:unsent'))); await p.waitForTimeout(1600);
    const sheet=await p.evaluate(()=>{const els=[...document.querySelectorAll('div')].filter(x=>/إعادة المحاولة/.test(x.innerText||'')&&x.innerText.length<500); const d=els.sort((a,b)=>a.innerText.length-b.innerText.length)[0]; return d?d.innerText.replace(/\n+/g,' | '):null;});
    await p.screenshot({path:'/downloads/shots/FIX-controlled-390-ar.png'});
    console.log('CONTROLLED', JSON.stringify({sheet})); await c.close(); }
  await b.close();
})();
