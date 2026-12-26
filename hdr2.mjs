import { chromium } from 'playwright';
import fs from 'fs';
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const b=await chromium.launch();
for (const w of [390,717,1440]) {
  const c=await b.newContext({viewport:{width:w,height:844},deviceScaleFactor:2,hasTouch:w<768,isMobile:w<768});
  const p=await c.newPage();
  await p.context().addCookies([
    {name:'pharma_session',value:cashier,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
    {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded',timeout:60000});
  await p.waitForTimeout(2200);
  const m=await p.evaluate(()=>{
    const out={};
    for (const id of ['global-search','global-search-mobile-input']) {
      const e=document.querySelector(`[data-testid="${id}"]`);
      if (!e) { out[id]='absent'; continue; }
      const r=e.getBoundingClientRect(); const cs=getComputedStyle(e);
      const cv=document.createElement('canvas').getContext('2d'); cv.font=`${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      out[id]={w:Math.round(r.width),h:Math.round(r.height),disp:cs.display,ph:e.placeholder,need:Math.round(cv.measureText(e.placeholder).width+parseFloat(cs.paddingInlineStart)+parseFloat(cs.paddingInlineEnd))};
    }
    return out;
  });
  console.log(w, JSON.stringify(m));
  await c.close();
}
await b.close();
