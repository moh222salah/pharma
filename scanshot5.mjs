import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const B='http://localhost:3100', out='/downloads/shots/';
const b=await chromium.launch(); const r={};
for(const [w,h] of [[390,844],[717,900],[1440,900]]){
  const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage();
  // hero
  await p.goto(B+'/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1300);
  r['hero'+w]=await p.evaluate(()=>{
    const s=document.querySelector('.phx-search'), btn=document.querySelector('[data-testid="pos-scan-open"]');
    const sb=s?.getBoundingClientRect(), bb=btn?.getBoundingClientRect();
    return {inside:!!(sb&&bb)&&bb.left>=sb.left-1&&bb.right<=sb.right+1&&bb.top>=sb.top-1&&bb.bottom<=sb.bottom+1,
      tile: bb&&{w:Math.round(bb.width),h:Math.round(bb.height)}, overflow:document.documentElement.scrollWidth-window.innerWidth,
      tiles:document.querySelectorAll('.phx-scan').length};
  });
  await p.screenshot({path:out+`SCAN5-hero-${w}.png`,clip:{x:0,y:0,width:w,height:Math.min(h,430)}});
  // products + scan
  await p.goto(B+'/ar/products',{waitUntil:'networkidle'}); await p.waitForTimeout(1100);
  await p.screenshot({path:out+`SCAN5-products-${w}.png`,clip:{x:0,y:0,width:w,height:Math.min(h,430)}});
  await p.click('h1').catch(()=>{});
  await p.keyboard.type('6221031001234',{delay:12}); await p.keyboard.press('Enter'); await p.waitForTimeout(1400);
  r['known'+w]=await p.evaluate(()=>{
    const n=document.querySelector('[data-testid="products-scan-note"]');
    const nb=n?.getBoundingClientRect();
    return {note:n?.textContent??null, editor:!!document.querySelector('[data-testid="catalogue-order-PH-000548"]'),
      noteVisible: nb? (nb.top>=0 && nb.bottom<=window.innerHeight):null,
      noteBottom: nb? Math.round(nb.bottom):null, overflow:document.documentElement.scrollWidth-window.innerWidth};
  });
  await p.screenshot({path:out+`SCAN5-known-${w}.png`});
  await c.close();
}
console.log(JSON.stringify(r,null,1)); await b.close();
