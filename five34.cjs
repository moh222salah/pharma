const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const BASE='http://localhost:3100';
const click=(p,s)=>p.evaluate((x)=>{const e=document.querySelector(x); if(!e) return false; e.click(); return true;},s);
const toast=p=>p.evaluate(()=>{const t=document.querySelector('[role="status"]'); return t?t.textContent.trim():null;});
(async()=>{
  const b=await chromium.launch();
  const mk=async()=>{const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,locale:'ar-EG'});
    await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
    const p=await c.newPage(); p.setDefaultTimeout(20000);
    await p.goto(BASE+'/ar/pos',{waitUntil:'domcontentloaded'}); await p.waitForTimeout(3000); return {c,p};};
  const find=async(p,name)=>{ await p.fill('[data-testid="pos-search"]',name); await p.waitForTimeout(1400);
    return p.evaluate(()=>{const t=document.querySelector('[data-testid^="pos-product-"]'); return t?t.innerText.replace(/\s+/g,' ').slice(0,60):null;});};
  // CHECK 3
  { const {c,p}=await mk(); const tile=await find(p,'ماكسيبيمي');
    await p.evaluate(()=>document.querySelector('[data-testid^="pos-product-"]').click());
    await p.waitForTimeout(250); const t=await toast(p);
    await p.screenshot({path:'/downloads/shots/FIVE-expired-390-ar.png'});
    console.log('CHECK3', JSON.stringify({tile, toast:t})); await c.close(); }
  // CHECK 4a
  { const {c,p}=await mk(); const tile=await find(p,'ميفورتيس');
    await p.evaluate(()=>document.querySelector('[data-testid^="pos-product-"]').click());
    await p.waitForTimeout(250); const t=await toast(p);
    await p.screenshot({path:'/downloads/shots/FIVE-controlled-390-ar.png'});
    console.log('CHECK4a', JSON.stringify({tile, toast:t})); await c.close(); }
  // CHECK 4b
  { const {c,p}=await mk(); const tile=await find(p,'فينادون');
    await p.evaluate(()=>document.querySelector('[data-testid^="pos-product-"]').click());
    await p.waitForTimeout(400);
    await click(p,'.dock-cart-tile'); await p.waitForTimeout(900);
    const rx=await p.evaluate(()=>!!document.querySelector('[data-testid="pos-rx-no"]'));
    const line=await p.evaluate(()=>{const m=document.body.innerText.match(/[^\n]*الوصفة[^\n]*/); return m?m[0].trim():null;});
    await p.screenshot({path:'/downloads/shots/FIVE-prescription-390-ar.png'});
    console.log('CHECK4b', JSON.stringify({tile, rxField:rx, line})); await c.close(); }
  await b.close();
})();
