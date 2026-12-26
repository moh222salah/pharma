import { chromium } from 'playwright';
import fs from 'fs';
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
const p=await c.newPage();
await p.context().addCookies([
  {name:'pharma_session',value:cashier,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
  {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded',timeout:60000});
await p.waitForTimeout(2500);
const m=await p.evaluate(()=>{
  const hdr=document.querySelector('header');
  const kids=[...hdr.querySelectorAll('input,button,[role="search"],a')].map(e=>{const r=e.getBoundingClientRect();return {tag:e.tagName,test:e.getAttribute('data-testid'),cls:(e.className||'').toString().slice(0,40),w:Math.round(r.width),h:Math.round(r.height),ph:e.placeholder||'',txt:(e.innerText||'').slice(0,20)};}).filter(x=>x.w>0);
  return {headerH:Math.round(hdr.getBoundingClientRect().height), kids};
});
console.log(JSON.stringify(m,null,1).slice(0,1800));
await b.close();
