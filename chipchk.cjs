const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
(async()=>{const b=await chromium.launch();
for(const [w,h] of [[390,844],[768,1024],[1440,900]]){
 const c=await b.newContext({viewport:{width:w,height:h},locale:'ar-EG'});
 await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
 await c.addInitScript(()=>{try{localStorage.setItem('pharma-theme','light')}catch(e){}});
 const p=await c.newPage();
 await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded'}); await p.waitForTimeout(2500);
 const r=await p.evaluate(()=>{const e=document.querySelector('.phx-statuschip');const cs=getComputedStyle(e);const b=e.getBoundingClientRect();
  return {text:e.textContent.trim(), w:Math.round(b.width),h:Math.round(b.height),sw:e.scrollWidth,sh:e.scrollHeight,
   whiteSpace:cs.whiteSpace, overflow:cs.overflow, fontSize:cs.fontSize, lh:cs.lineHeight, top:Math.round(b.top), phxTop:Math.round(document.querySelector('.phx').getBoundingClientRect().top)};});
 console.log(w, JSON.stringify(r));
 const phx=await p.locator('.phx').first();
 await phx.screenshot({path:`/downloads/shots/CHIP-${w}.png`});
}
await b.close();})();
