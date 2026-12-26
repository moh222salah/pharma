import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch(); const out={};
for (const [w,h] of [[390,844],[717,900],[1440,900]]) {
  const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1800);
  const m=await p.evaluate(()=>{
    const hint=document.querySelector('[data-testid="pos-hint"]');
    const field=document.querySelector('.phx-field');
    const hb=hint.getBoundingClientRect(), fb=field.getBoundingClientRect();
    return {hint:hint.textContent, hintW:Math.round(hb.width), fieldW:Math.round(fb.width),
      clipped: hint.scrollWidth>hint.clientWidth+1, insideField: hb.left>=fb.left-1 && hb.right<=fb.right+1,
      anim:getComputedStyle(hint).animationName, dir:getComputedStyle(document.querySelector('[data-testid="pos-search"]')).direction,
      overflow:document.documentElement.scrollWidth-innerWidth};
  });
  out[w]=m;
  await p.screenshot({path:`/downloads/shots/HINT8-${w}.png`,clip:{x:0,y:0,width:w,height:Math.min(h,460)}});
  if (w===390) { await p.focus('[data-testid="pos-search"]'); await p.type('[data-testid="pos-search"]','Cal 500',{delay:40}); await p.waitForTimeout(400);
    out.typed=await p.evaluate(()=>{const i=document.querySelector('[data-testid="pos-search"]');return {dir:getComputedStyle(i).direction, value:i.value, hint:!!document.querySelector('[data-testid="pos-hint"]')};});
    await p.screenshot({path:'/downloads/shots/HINT8-typed-390.png',clip:{x:0,y:0,width:390,height:460}});
  }
  await c.close();
}
console.log(JSON.stringify(out,null,1)); await b.close();
