import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch(); const c=await b.newContext({viewport:{width:390,height:844},locale:'ar-EG'});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,120));}); p.on('pageerror',e=>errs.push('PAGEERR '+e.message.slice(0,160)));
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
console.log(JSON.stringify(await p.evaluate(()=>{
  const f=document.querySelector('[data-testid="pos-float-cart"]');
  const cs=f?getComputedStyle(f):null;
  const bb=f?.getBoundingClientRect();
  return {exists:!!f, disp:cs?.display, vis:cs?.visibility, box:bb&&{x:Math.round(bb.x),y:Math.round(bb.y),w:Math.round(bb.width),h:Math.round(bb.height)},
    aside:!!document.querySelector('aside.cart-sheet'), asideCls:document.querySelector('aside')?.className?.slice(0,60)};
}),null,1));
await p.click('[data-testid="pos-float-cart"]',{force:true}).catch(e=>console.log('clickerr',e.message.slice(0,80)));
await p.waitForTimeout(800);
console.log(JSON.stringify(await p.evaluate(()=>({sheet:!!document.querySelector('.cart-sheet'), asides:[...document.querySelectorAll('aside')].map(a=>a.className.slice(0,40))})),null,1));
console.log('errs',errs.slice(0,4));
await b.close();
