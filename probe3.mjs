import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const p=await c.newPage(); const errs=[];
p.on('pageerror',e=>errs.push('PAGEERR '+e.message.slice(0,200)));
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
await p.click('[data-testid="pos-float-cart"]',{force:true}).catch(e=>errs.push('click:'+e.message.slice(0,60)));
await p.waitForTimeout(800);
console.log(JSON.stringify(await p.evaluate(()=>({
  sheet:!!document.querySelector('.cart-sheet'),
  asides:[...document.querySelectorAll('aside')].map(a=>a.className.slice(0,50)),
  dock: document.querySelector('[data-testid="pos-float-cart"]')?.getAttribute('aria-expanded')
})),null,1));
console.log('errs',errs.slice(0,3));
await b.close();
