import { chromium } from 'playwright';
import fs from 'fs';
const tok = fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const B='http://localhost:3100', out='/downloads/shots/';
const b=await chromium.launch(); const r={};
for (const [w,h] of [[390,844],[1440,900]]) {
  const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); await p.goto(B+'/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
  const openCart = async () => {
    if (w<1024) await p.click('[data-testid="pos-float-cart"]',{force:true});
    else await p.click('[data-testid="pos-cart-toggle"]',{force:true});
    await p.waitForTimeout(700);
  };
  await openCart();
  r['empty'+w]=await p.evaluate(()=>{
    const sc=document.querySelector('.cart-sheet .scroll-y');
    const hint=[...document.querySelectorAll('.cart-sheet p')].find(e=>/امسح الباركود أو اضغط|Scan a barcode/.test(e.textContent||''));
    const hb=hint?.getBoundingClientRect(); const sb=sc.getBoundingClientRect();
    return {hintWhole: hb? (hb.bottom<=sb.bottom+0.5 && hb.top>=sb.top-0.5):null, hintBottom:Math.round(hb?.bottom||0), scrollerBottom:Math.round(sb.bottom),
      scroller:{sh:sc.scrollHeight, ch:sc.clientHeight, fits: sc.scrollHeight<=sc.clientHeight+1}};
  });
  await p.screenshot({path:out+`WIN2-empty-${w}.png`});
  await p.click('[data-testid="pos-cart-close"]',{force:true}); await p.waitForTimeout(300);
  const cards=await p.$$eval('[data-testid^="pos-product-"]',e=>e.slice(0,11).map(x=>x.getAttribute('data-testid')));
  for (const t of cards) { await p.click(`[data-testid="${t}"]`,{force:true}); await p.waitForTimeout(110); }
  await openCart();
  r['filled'+w]=await p.evaluate(()=>{
    const sc=document.querySelector('.cart-sheet .scroll-y'); const sb=sc.getBoundingClientRect();
    const rows=[...document.querySelectorAll('[data-cart-line]')];
    const fully=rows.filter(e=>{const b=e.getBoundingClientRect(); return b.top>=sb.top-0.5 && b.bottom<=sb.bottom+0.5;}).length;
    const first=rows[0]?.getBoundingClientRect();
    const tot=document.querySelector('[data-testid="pos-total"]').getBoundingClientRect();
    const pay=document.querySelector('[data-testid="pos-pay-open"]').getBoundingClientRect();
    const win=document.querySelector('.cart-sheet').getBoundingClientRect();
    return {qty:document.querySelector('[data-testid="pos-float-count"]')?.textContent,
      fullRows:fully, rowH:Math.round(first?.height||0), firstRowClipped: first? first.top < sb.top-0.5 : null,
      scrollTop:Math.round(sc.scrollTop),
      totalIn: tot.top>=win.top && tot.bottom<=win.bottom, payIn: pay.top>=win.top && pay.bottom<=win.bottom,
      areaPct:Math.round((win.width*win.height)/(innerWidth*innerHeight)*1000)/10,
      overflow:document.documentElement.scrollWidth-innerWidth};
  });
  await p.screenshot({path:out+`WIN2-filled-${w}.png`});
  if (w===390) {
    await p.click('[data-testid="pos-pay-open"]',{force:true}); await p.waitForTimeout(700);
    r.pay390=await p.evaluate(()=>{const win=document.querySelector('.pay-window').getBoundingClientRect();
      const done=document.querySelector('[data-testid="pos-complete"]').getBoundingClientRect();
      return {areaPct:Math.round((win.width*win.height)/(innerWidth*innerHeight)*1000)/10, completeIn: done.top>=win.top&&done.bottom<=win.bottom};});
    await p.screenshot({path:out+'WIN2-pay-390.png'});
  }
  await c.close();
}
// hero placeholder fit at 390 and 717
for (const w of [390,717]) {
  const c=await b.newContext({viewport:{width:w,height:844},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); await p.goto(B+'/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1200);
  r['hero'+w]=await p.evaluate(()=>{
    const inp=document.querySelector('[data-testid="pos-search"]');
    const ph=inp.getAttribute('placeholder');
    const cs=getComputedStyle(inp);
    const c2=document.createElement('canvas').getContext('2d');
    c2.font=`${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const textW=Math.ceil(c2.measureText(ph||'').width);
    return {placeholder:ph, textW, boxW:inp.clientWidth, fits:textW<=inp.clientWidth-4};
  });
  await p.screenshot({path:out+`WIN2-hero-${w}.png`,clip:{x:0,y:0,width:w,height:430}});
  await c.close();
}
console.log(JSON.stringify(r,null,1)); await b.close();
