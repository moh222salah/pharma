import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch(); const c=await b.newContext({viewport:{width:390,height:844},locale:'ar-EG'});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const p=await c.newPage(); await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1400);
for (const t of (await p.$$eval('[data-testid^="pos-product-"]',e=>e.slice(0,3).map(x=>x.getAttribute('data-testid'))))) { await p.click(`[data-testid="${t}"]`,{force:true}); await p.waitForTimeout(120); }
await p.click('[data-testid="pos-float-cart"]',{force:true}); await p.waitForTimeout(600);
await p.click('[data-testid="pos-pay-open"]',{force:true}); await p.waitForTimeout(700);
console.log(JSON.stringify(await p.evaluate(()=>{
  const win=document.querySelector('.pay-window'), wrap=document.querySelector('[data-testid="pos-pay-sheet"]');
  const head=win.firstElementChild, body=win.querySelector('.scroll-y'), foot=win.lastElementChild;
  const R=e=>{const b=e.getBoundingClientRect();return {y:Math.round(b.y),h:Math.round(b.height),x:Math.round(b.x),w:Math.round(b.width)};};
  return {win:R(win), wrap:R(wrap), head:R(head), body:R(body), foot:R(foot),
    winCS:{h:getComputedStyle(win).height, of:getComputedStyle(win).overflow, dsp:getComputedStyle(win).display, vis:getComputedStyle(win).visibility},
    wrapCS:{pos:getComputedStyle(wrap).position, bottom:getComputedStyle(wrap).bottom, h:getComputedStyle(wrap).height}};
}),null,1));
await b.close();
