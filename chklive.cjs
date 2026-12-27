const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-prod','utf8').trim();
(async()=>{const b=await chromium.launch();
for(const [w,h] of [[390,844],[768,1024],[1440,900]]){
 const c=await b.newContext({viewport:{width:w,height:h},locale:'ar-EG'});
 await c.addCookies([{name:'pharma_session',value:tok,domain:'pharma-phi-three.vercel.app',path:'/'}]);
 await c.addInitScript(()=>{try{localStorage.setItem('pharma-theme','light')}catch(e){}});
 const p=await c.newPage(); await p.goto('https://pharma-phi-three.vercel.app/ar/pos',{waitUntil:'domcontentloaded'}); await p.waitForTimeout(2800);
 const r=await p.evaluate(()=>{const e=document.querySelector('.phx-statuschip');const b=e.getBoundingClientRect();
  const row=document.querySelector('.phx-row'); const rb=row.getBoundingClientRect();
  const kids=[...row.children].map(k=>{const x=k.getBoundingClientRect();return {c:k.className.split(' ')[0],w:Math.round(x.width),l:Math.round(x.left),r:Math.round(x.right)};});
  return {chipW:Math.round(b.width),chipSW:e.scrollWidth,txt:e.textContent.trim(),shiftLine:!!document.querySelector('[data-testid=pos-shift-line]'),rowW:Math.round(rb.width),rowL:Math.round(rb.left),kids};});
 console.log(w, JSON.stringify(r));
 await c.close();
}
await b.close();})();
