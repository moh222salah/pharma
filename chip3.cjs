const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
(async()=>{const b=await chromium.launch();
for(const theme of ['light','dark']){
  const c=await b.newContext({viewport:{width:768,height:1024},locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  await c.addInitScript((t)=>{try{localStorage.setItem('pharma-theme',t)}catch(e){}},theme);
  const p=await c.newPage();
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded'}); await p.waitForTimeout(2500);
  const r=await p.evaluate(()=>{const e=document.querySelector('.phx-statuschip');const b=e.getBoundingClientRect();
    return {w:Math.round(b.width),sw:e.scrollWidth,x:Math.round(b.x),y:Math.round(b.y)};});
  console.log(theme,JSON.stringify(r));
  await p.screenshot({path:`/downloads/shots/CHIP-${theme}-768.png`, clip:{x:Math.max(0,r.x-30),y:Math.max(0,r.y-16),width:r.w+70,height:r.h?undefined:40}}).catch(async()=>{
    await p.screenshot({path:`/downloads/shots/CHIP-${theme}-768.png`, clip:{x:Math.max(0,r.x-30),y:Math.max(0,r.y-16),width:r.w+70,height:46}});});
  await c.close();
}
await b.close();})();
