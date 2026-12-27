const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
(async()=>{const b=await chromium.launch();
for(const w of [360,390,768]){
 const c=await b.newContext({viewport:{width:w,height:900},locale:'ar-EG'});
 await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
 await c.addInitScript(()=>{try{localStorage.setItem('pharma-theme','light')}catch(e){}});
 const p=await c.newPage(); await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded'}); await p.waitForTimeout(2500);
 const r=await p.evaluate(()=>{const e=document.querySelector('.phx-statuschip');const bb=e.getBoundingClientRect();
  const head=e.parentElement; const hb=head.getBoundingClientRect();
  return {w:Math.round(bb.width),sw:e.scrollWidth,l:Math.round(bb.left),r:Math.round(bb.right),headW:Math.round(hb.width),headSW:head.scrollWidth,txt:e.textContent.trim(),docSW:document.documentElement.scrollWidth};});
 console.log(w, JSON.stringify(r));
 await c.close();}
await b.close();})();
