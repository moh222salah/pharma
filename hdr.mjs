import { chromium } from 'playwright';
import fs from 'fs';
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const b=await chromium.launch();
for (const w of [390,717]) {
  const c=await b.newContext({viewport:{width:w,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.context().addCookies([
    {name:'pharma_session',value:cashier,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
    {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded',timeout:60000});
  await p.waitForTimeout(2400);
  const m=await p.evaluate(()=>{
    const inp=document.querySelector('[data-testid="global-search-mobile-input"]');
    const r=inp.getBoundingClientRect();
    // width the placeholder needs, measured in the field's own font
    const cs=getComputedStyle(inp);
    const cv=document.createElement('canvas').getContext('2d');
    cv.font=`${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const textW=cv.measureText(inp.placeholder).width;
    const padL=parseFloat(cs.paddingInlineStart), padR=parseFloat(cs.paddingInlineEnd);
    const pill=document.querySelector('.dock-cart').getBoundingClientRect();
    const dock=document.querySelector('.dock').getBoundingClientRect();
    const tiny=[...document.querySelectorAll('button,a,input,[role="button"]')].filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.height>0&&(b.height<44||b.width<44);}).length;
    return {field:Math.round(r.width), need:Math.round(textW+padL+padR), fits: r.width >= textW+padL+padR+2,
      pillTop:Math.round(pill.top), dockTop:Math.round(dock.top), pillAboveDock: Math.round(dock.top-pill.top),
      pillH:Math.round(pill.height), overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth, tiny};
  });
  console.log(w, JSON.stringify(m), 'errs', errs.length);
  await p.screenshot({path:`/downloads/shots/HDR-${w}.png`});
  await c.close();
}
await b.close();
