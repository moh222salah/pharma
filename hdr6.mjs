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
  await p.waitForTimeout(4000);
  const m=await p.evaluate(()=>{
    const hdr=[...document.querySelectorAll('header')].find(h=>h.getBoundingClientRect().width>0);
    const controls=[...hdr.querySelectorAll('button,input,a,[data-testid]')].filter(e=>e.getBoundingClientRect().width>0).map(e=>e.getAttribute('data-testid')||e.tagName);
    const brand=document.querySelector('[data-testid="header-brand"]');
    const br=brand?brand.getBoundingClientRect():null;
    const ph=document.querySelector('[data-testid="pos-search"]').placeholder;
    const phW=(()=>{const e=document.querySelector('[data-testid="pos-search"]');const cs=getComputedStyle(e);const cv=document.createElement('canvas').getContext('2d');cv.font=`${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;return Math.round(cv.measureText(ph.replace(/\u2068|\u2069/g,'')).width+parseFloat(cs.paddingInlineStart)+parseFloat(cs.paddingInlineEnd));})();
    const pw=Math.round(document.querySelector('[data-testid="pos-search"]').getBoundingClientRect().width);
    return {controls, brandVisible: br?Math.round(br.width):0, brandClipped: br? br.right>window.innerWidth+0.5 || br.left< -0.5 : null,
      heroPh: ph.replace(/\u2068|\u2069/g,''), heroPhFits: pw>=phW, heroFieldW:pw, overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth};
  });
  console.log(w, JSON.stringify(m), 'errs', errs.length);
  await p.screenshot({path:`/downloads/shots/HDR2-${w}.png`});
  await c.close();
}
await b.close();
