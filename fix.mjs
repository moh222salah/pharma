import { chromium } from 'playwright';
import fs from 'fs';
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const CASHIER_ID='91a87b56-7901-4775-a0d2-313631d35d23';
const b=await chromium.launch();
for (const w of [717, 390, 1440]) {
  const c=await b.newContext({viewport:{width:w,height:w===1440?900:900},deviceScaleFactor:2,hasTouch:w<768,isMobile:w<768});
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.context().addCookies([
    {name:'pharma_session',value:cashier,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
    {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded',timeout:60000});
  await p.waitForTimeout(2600);
  const m=await p.evaluate(()=>{
    const r=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return {t:Math.round(b.top),b:Math.round(b.bottom),h:Math.round(b.height),l:Math.round(b.left),r:Math.round(b.right)};};
    const info=document.querySelector('.phx-info'), title=document.querySelector('.phx-title'), tile=document.querySelector('.phx-tile');
    const overlap=(a,b)=>a&&b&&!(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top);
    const ir=info?.getBoundingClientRect(), tr=title?.getBoundingClientRect(), tir=tile?.getBoundingClientRect();
    const tiny=[...document.querySelectorAll('button,a,input,[role="button"]')].filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.height>0&&(b.height<44||b.width<44);}).length;
    const nameEl=document.querySelector('.pos-card .line-clamp-2');
    return {hero:r('.phx'), scan:r('.phx-scan'), infoOverTitle:overlap(ir,tr), infoOverTile:overlap(ir,tir),
      nameLines:nameEl?Math.round(nameEl.getBoundingClientRect().height/ (parseFloat(getComputedStyle(nameEl).lineHeight)||16)):null,
      overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth, tiny};
  });
  console.log(w, JSON.stringify(m), 'errs', errs.length);
  await p.screenshot({path:`/downloads/shots/FIX-${w}.png`});
  await c.close();
}
// drawer + popover on the phone
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
const p=await c.newPage();
await p.context().addCookies([{name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);
await p.goto('http://localhost:3100/ar/today',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(700);
await p.evaluate(async(id)=>{await fetch(`/api/users/${id}/impersonate`,{method:'POST'});},CASHIER_ID);
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2200);
await p.click('[data-testid="connection-dot"]');
await p.waitForTimeout(600);
const pop=await p.evaluate(()=>{const e=document.querySelector('[data-testid="connection-panel"]');const b=e.getBoundingClientRect();const t=document.querySelector('[data-testid="connection-dot"]').getBoundingClientRect();
  return {panel:{l:Math.round(b.left),r:Math.round(b.right),t:Math.round(b.top),b:Math.round(b.bottom)}, trigger:{l:Math.round(t.left),r:Math.round(t.right)}, vw:window.innerWidth};});
console.log('POPOVER', JSON.stringify(pop));
await p.screenshot({path:'/downloads/shots/FIX-popover.png'});
await b.close();
