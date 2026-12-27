const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
(async()=>{
  const b=await chromium.launch();
  // 1) the floating entry vs the last shelf card at the end of the scroll, 390 light
  let c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  await c.addInitScript(()=>{try{localStorage.setItem('pharma-theme','light')}catch(e){}});
  let p=await c.newPage(); p.setDefaultTimeout(20000);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded'}); await p.waitForTimeout(2500);
  await p.evaluate(()=>window.scrollTo(0,document.body.scrollHeight)); await p.waitForTimeout(1200);
  const fab=await p.evaluate(()=>{
    const f=document.querySelector('[data-testid="dock-tawasul"]');
    const cards=[...document.querySelectorAll('[data-testid^="pos-product-"]')];
    const last=cards[cards.length-1];
    const R=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {t:Math.round(r.top),b:Math.round(r.bottom),l:Math.round(r.left),r:Math.round(r.right)};};
    const fr=R(f), lr=R(last);
    const overlap = fr&&lr ? !(lr.b<fr.t||lr.t>fr.b||lr.r<fr.l||lr.l>fr.r) : null;
    return {fab:fr, lastCard:lr, overlap, cards:cards.length, scrollY:Math.round(window.scrollY)};
  });
  console.log('J1', JSON.stringify(fab));
  await p.screenshot({path:'/downloads/shots/DAY-390-ar-light-endscroll.png'});
  await c.close();
  // 2) the watermark art box vs the band at 1440
  c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  await c.addInitScript(()=>{try{localStorage.setItem('pharma-theme','light')}catch(e){}});
  p=await c.newPage(); p.setDefaultTimeout(20000);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded'}); await p.waitForTimeout(2500);
  const art=await p.evaluate(()=>{
    const band=document.querySelector('.phx').getBoundingClientRect();
    const ms=[...document.querySelectorAll('.phx-m')].map(m=>{const r=m.getBoundingClientRect();return {l:Math.round(r.left),r:Math.round(r.right),w:Math.round(r.width)};});
    const visible=ms.filter(m=>m.w>0);
    return {band:{l:Math.round(band.left),r:Math.round(band.right),w:Math.round(band.width)}, art:visible,
      artSpan: visible.length? {l:Math.min(...visible.map(m=>m.l)), r:Math.max(...visible.map(m=>m.r))} : null};
  });
  console.log('J2', JSON.stringify(art));
  await b.close();
})();
