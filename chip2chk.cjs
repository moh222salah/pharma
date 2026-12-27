const { chromium } = require('playwright'); const fs=require('fs');
const tokq=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const tokp=fs.readFileSync('/tmp/tok-prod','utf8').trim();
(async()=>{const b=await chromium.launch();
for(const [name,BASE,HOST,tok] of [['QA','http://localhost:3100','localhost',tokq],['LIVE','https://pharma-phi-three.vercel.app','pharma-phi-three.vercel.app',tokp]]){
 for(const [w,h] of [[390,844],[768,1024],[1440,900]]){
  const c=await b.newContext({viewport:{width:w,height:h},locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:HOST,path:'/'}]);
  await c.addInitScript(()=>{try{localStorage.setItem('pharma-theme','light')}catch(e){}});
  const p=await c.newPage();
  await p.goto(BASE+'/ar/pos',{waitUntil:'domcontentloaded'}); await p.waitForTimeout(2600);
  const r=await p.evaluate(()=>{const e=document.querySelector('.phx-statuschip');const b=e.getBoundingClientRect();const cs=getComputedStyle(e);
   return {w:Math.round(b.width),sw:e.scrollWidth,h:Math.round(b.height),pad:cs.paddingLeft+'/'+cs.paddingRight, txt:e.textContent.trim()};});
  console.log(name,w,JSON.stringify(r));
  if(w===768){const box=await p.locator('.phx-statuschip').boundingBox(); await p.screenshot({path:`/downloads/shots/CHIP-${name}-768.png`, clip:{x:Math.max(0,box.x-20),y:Math.max(0,box.y-14),width:box.width+60,height:box.height+28}});}
  await c.close();
 }
}
await b.close();})();
