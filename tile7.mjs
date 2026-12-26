import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch();
for (const [w,h] of [[390,844],[1440,900]]) {
  const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:3,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1200);
  const t=await p.$('[data-testid="pos-scan-open"]');
  await t.screenshot({path:`/downloads/shots/TILE7-${w}.png`});
  await p.screenshot({path:`/downloads/shots/HERO7-${w}.png`,clip:{x:0,y:0,width:w,height:Math.min(h,460)}});
  console.log(w, JSON.stringify(await p.evaluate(()=>{
    const t=document.querySelector('[data-testid="pos-scan-open"]'), l=document.querySelector('.phx-scan-line');
    const tb=t.getBoundingClientRect(), lb=l.getBoundingClientRect();
    return {tile:{w:Math.round(tb.width),h:Math.round(tb.height)}, line:{w:Math.round(lb.width),h:Math.round(lb.height),bottomGap:Math.round(tb.bottom-lb.bottom),inside: lb.top>=tb.top&&lb.bottom<=tb.bottom},
      bg:getComputedStyle(t,'::before').backgroundImage.slice(0,40)};
  })));
  await c.close();
}
await b.close();
