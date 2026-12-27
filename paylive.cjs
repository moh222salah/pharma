const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-prod','utf8').trim();
const click=(p,s)=>p.evaluate((x)=>{const e=document.querySelector(x); if(!e) return false; e.click(); return true;},s);
(async()=>{
  const b=await chromium.launch();
  for (const [w,h] of [[390,844],[1440,900]]) {
    for (const locale of ['ar','en']) {
      const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,locale});
      await c.addCookies([{name:'pharma_session',value:tok,domain:'pharma-phi-three.vercel.app',path:'/'}]);
      const p=await c.newPage(); p.setDefaultTimeout(20000);
      await p.goto('https://pharma-phi-three.vercel.app/'+locale+'/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(2200);
      await click(p,'[data-testid^="pos-product-"]'); await p.waitForTimeout(400);
      let opened = await click(p,'.dock-cart-tile'); if(!opened) opened = await click(p,'.pos-cart-bar button, .pos-cart-bar a');
      await p.waitForTimeout(800);
      await click(p,'[data-testid="pos-pay-open"]'); await p.waitForTimeout(1200);
      const m = await p.evaluate(()=>{
        const field=document.querySelector('[data-testid="pos-paid"]');
        const body=field ? field.closest('.overflow-y-auto') : null;
        const footer=document.querySelector('[data-testid="pos-complete"]')?.closest('div');
        const r=(el)=>{if(!el) return null; const b=el.getBoundingClientRect(); return {top:Math.round(b.top),bottom:Math.round(b.bottom),h:Math.round(b.height),x:Math.round(b.x),w:Math.round(b.width)};};
        return {field:r(field), body:r(body), footer:r(footer),
                clearTop: field&&body ? Math.round(field.getBoundingClientRect().top - body.getBoundingClientRect().top) : null,
                clearBottom: field&&body ? Math.round(body.getBoundingClientRect().bottom - field.getBoundingClientRect().bottom) : null,
                whole: field&&body ? (field.getBoundingClientRect().top >= body.getBoundingClientRect().top - 0.5 && field.getBoundingClientRect().bottom <= body.getBoundingClientRect().bottom + 0.5) : null,
                scroll: body ? { sh: body.scrollHeight, ch: body.clientHeight, over: body.scrollHeight - body.clientHeight } : null,
                change: (()=>{const el=document.querySelector('[data-testid="pos-change"]'); if(!el) return null; const r=el.getBoundingClientRect(); const bb=body.getBoundingClientRect(); return {bottom:Math.round(r.bottom), bodyBottom:Math.round(bb.bottom), visible: r.bottom <= bb.bottom + 0.5};})()};
      });
      console.log(w, locale, JSON.stringify(m));
      await p.screenshot({path:`/downloads/shots/LIVEPAY-${w}-${locale}.png`});
      await c.close();
    }
  }
  await b.close();
})();
