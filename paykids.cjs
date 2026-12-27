const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const click=(p,s)=>p.evaluate((x)=>{const e=document.querySelector(x); if(!e) return false; e.click(); return true;},s);
(async()=>{
  const b=await chromium.launch();
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,locale:'ar'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(20000);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(2200);
  await click(p,'[data-testid^="pos-product-"]'); await p.waitForTimeout(400);
  await click(p,'.dock-cart-tile'); await p.waitForTimeout(700);
  await click(p,'[data-testid="pos-pay-open"]'); await p.waitForTimeout(1000);
  const kids = await p.evaluate(()=>{
    const field=document.querySelector('[data-testid="pos-paid"]');
    const body=field.closest('.overflow-y-auto');
    return Array.from(body.children).map((el)=>{const r=el.getBoundingClientRect(); return {tag:el.tagName.toLowerCase(), cls:(el.className||'').toString().slice(0,50), h:Math.round(r.height), top:Math.round(r.top)};});
  });
  console.log(JSON.stringify(kids,null,1));
  await b.close();
})();
