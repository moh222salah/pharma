const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{
  const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
  const b=await chromium.launch(); const out={};
  for (const [w,h,tag] of [[390,844,'390'],[1440,900,'1440']]) {
    const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,locale:'ar-EG'});
    await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
    const p=await c.newPage(); p.setDefaultTimeout(9000);
    await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1600);
    for (let i=0;i<2;i++){ const add=p.locator('[data-testid^="pos-product-"]').nth(i); if(await add.count()) await add.evaluate(el=>el.click()); await p.waitForTimeout(350); }
    await p.screenshot({path:`/downloads/shots/P3-pos-${tag}.png`});
    // scroll to the end: the last row must sit clear of the pill
    await p.evaluate(()=>window.scrollTo(0, document.body.scrollHeight));
    await p.waitForTimeout(900);
    out[tag]=await p.evaluate(()=>{
      const pill=document.querySelector('.cart-pill'); const pr=pill.getBoundingClientRect();
      const cards=[...document.querySelectorAll('[data-testid^="pos-product-"]')].map(e=>{const r=e.getBoundingClientRect();return {sku:e.getAttribute('data-testid'),x:r.x,y:r.y,w:r.width,h:r.height,b:r.bottom};});
      const last=cards.reduce((a,c)=>c.b>a.b?c:a,cards[0]);
      const overlaps=!(last.x+last.w<pr.x||last.x>pr.x+pr.width||last.b<pr.y||last.y>pr.y+pr.height);
      return {pill:{x:Math.round(pr.x),y:Math.round(pr.y),w:Math.round(pr.width),h:Math.round(pr.height)}, last:{sku:last.sku,bottom:Math.round(last.b)}, lastUnderPill:overlaps, atBottom:Math.round(window.scrollY+innerHeight)>=document.body.scrollHeight-2};
    });
    await p.screenshot({path:`/downloads/shots/P3-end-${tag}.png`});
    await c.close();
  }
  console.log(JSON.stringify(out,null,1)); await b.close();
})();
