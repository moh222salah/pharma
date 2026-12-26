import { chromium } from 'playwright';
import fs from 'fs';
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const b=await chromium.launch();
for (const theme of ['light','dark']) {
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}},theme);
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.context().addCookies([
    {name:'pharma_session',value:cashier,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
    {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded',timeout:60000});
  await p.waitForTimeout(2800);
  const m=await p.evaluate(()=>{
    const r=(s)=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return [Math.round(b.width),Math.round(b.height),Math.round(b.top),Math.round(b.bottom)];};
    const dock=document.querySelector('.dock'); const cards=[...document.querySelectorAll('.pos-card')].slice(0,4).map(c=>{const b=c.getBoundingClientRect();return [Math.round(b.width),Math.round(b.height)];});
    const tiny=[...document.querySelectorAll('button,a,[role="button"],input')].filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.height>0&&(b.height<44||b.width<44);}).map(e=>({t:(e.getAttribute('data-testid')||e.className||e.tagName).toString().slice(0,40),h:Math.round(e.getBoundingClientRect().height),w:Math.round(e.getBoundingClientRect().width)}));
    return {header:r('header.app-header-x'), hero:r('.phx'), dock:r('.dock'), dockBottomGap: dock?Math.round(window.innerHeight-dock.getBoundingClientRect().bottom):null,
      cards, firstRowVisible: cards[1] ? cards[1][3] : null,
      overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth, tiny: tiny.slice(0,8)};
  });
  console.log(theme, JSON.stringify(m), 'errs', errs.length);
  await p.screenshot({path:`/downloads/shots/MOB-${theme}-390.png`});
  await c.close();
}
await b.close();
