import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const B='http://localhost:3100', out='/downloads/shots/';
const b=await chromium.launch(); const r={};
for(const [w,h] of [[390,844],[768,900],[1440,900]]){
  const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); await p.goto(B+'/ar/products',{waitUntil:'networkidle'}); await p.waitForTimeout(1200);
  r['products'+w]=await p.evaluate(()=>{
    const btn=document.querySelector('[data-testid="products-scan-open"]');
    const bb=btn?.getBoundingClientRect();
    const small=[...document.querySelectorAll('button,a[href]')].filter(e=>{const b=e.getBoundingClientRect(); return b.width>0&&b.height>0&&(b.height<44||b.width<44);}).length;
    return {btn: bb&&{w:Math.round(bb.width),h:Math.round(bb.height),x:Math.round(bb.x),y:Math.round(bb.y)},
      overflow: document.documentElement.scrollWidth-window.innerWidth, smallTargets:small};
  });
  await p.screenshot({path:out+`SCAN4-products-${w}.png`,clip:{x:0,y:0,width:w,height:Math.min(h,430)}});
  // scan on this width too
  await p.click('h1').catch(()=>{});
  await p.keyboard.type('6221031001234',{delay:12}); await p.keyboard.press('Enter'); await p.waitForTimeout(1300);
  r['known'+w]=await p.evaluate(()=>({
    note:document.querySelector('[data-testid="products-scan-note"]')?.textContent??null,
    editor:!!document.querySelector('[data-testid="catalogue-order-PH-000548"]'),
    noteBox:(()=>{const n=document.querySelector('[data-testid="products-scan-note"]'); if(!n) return null; const b=n.getBoundingClientRect(); return {x:Math.round(b.x),w:Math.round(b.width),h:Math.round(b.height),right:Math.round(b.right)};})(),
    overflow: document.documentElement.scrollWidth-window.innerWidth,
  }));
  const card=await p.$('[data-testid="catalogue-card-PH-000548"]');
  if(card){ await card.scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
    await p.screenshot({path:out+`SCAN4-known-${w}.png`}); }
  await c.close();
}
console.log(JSON.stringify(r,null,1)); await b.close();
