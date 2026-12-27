const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const click=(p,s)=>p.evaluate((x)=>{const e=document.querySelector(x); if(!e) return false; e.click(); return true;},s);
(async()=>{
  const b=await chromium.launch();
  for (const [w,h] of [[390,844],[1440,900]]) for (const locale of ['ar','en']) {
    const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,locale});
    await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
    const p=await c.newPage(); p.setDefaultTimeout(20000);
    await p.goto('http://localhost:3100/'+locale+'/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(2000);
    await click(p,'[data-testid^="pos-product-"]'); await p.waitForTimeout(400);
    await click(p,'.dock-cart-tile'); await p.waitForTimeout(800);
    await click(p,'[data-testid="pos-pay-open"]'); await p.waitForTimeout(1000);
    const out = await p.evaluate(()=>{
      const all=[...document.querySelectorAll('button')].filter(b=>/^(500|200|100|50)$/.test(b.textContent.trim())||/بالظبط|Exact/i.test(b.textContent.trim()));
      return all.map(b=>{const r=b.getBoundingClientRect(); const cs=getComputedStyle(b);
        const lh=parseFloat(cs.lineHeight)||16; return {t:b.textContent.trim(),w:Math.round(r.width),h:Math.round(r.height),lines:Math.round(r.height/lh),ws:cs.whiteSpace};});
    });
    console.log(w,locale,JSON.stringify(out));
    await c.close();
  }
  await b.close();
})();
