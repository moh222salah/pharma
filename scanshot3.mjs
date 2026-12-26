import { chromium } from 'playwright';
import fs from 'fs';
const tok = fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const B='http://localhost:3100', out='/downloads/shots/';
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,locale:'ar-EG'});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const r={};
// known
let p=await c.newPage(); await p.goto(B+'/ar/products',{waitUntil:'networkidle'}); await p.waitForTimeout(1200);
await p.click('h1'); await p.keyboard.type('6221031001234',{delay:14}); await p.keyboard.press('Enter'); await p.waitForTimeout(1400);
r.known=await p.evaluate(()=>({
  note:document.querySelector('[data-testid="products-scan-note"]')?.textContent??null,
  editorOpen:!!document.querySelector('[data-testid="catalogue-order-PH-000548"]'),
  highlighted:!!document.querySelector('.cat-card.is-scanned'),
  dialog:!!document.querySelector('[role="dialog"]'),
}));
const card=await p.$('[data-testid="catalogue-card-PH-000548"]');
if(card){ await card.scrollIntoViewIfNeeded(); await p.waitForTimeout(400); const bb=await card.boundingBox(); await p.screenshot({path:out+'SCAN3-known-card-1440.png',clip:{x:Math.max(0,bb.x-16),y:Math.max(0,bb.y-16),width:Math.min(1440-bb.x+16,bb.width+32),height:Math.min(900-bb.y+16,bb.height+32)}}); }
await p.close();
// unknown
p=await c.newPage(); await p.goto(B+'/ar/products',{waitUntil:'networkidle'}); await p.waitForTimeout(1200);
await p.click('h1'); await p.keyboard.type('9990001112223',{delay:14}); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
r.unknown=await p.evaluate(()=>{
  const dlg=document.querySelector('[role="dialog"]');
  const ins=[...document.querySelectorAll('input')].filter(i=>i.value==='9990001112223');
  return {dialog:!!dlg, prefilled:ins.length>0, fieldLabels:ins.map(i=>i.closest('label')?.innerText?.split('\n')[0]??null), note:document.querySelector('[data-testid="products-scan-note"]')?.textContent??null};
});
await p.screenshot({path:out+'SCAN3-unknown-1440.png'});
await p.close();
console.log(JSON.stringify(r,null,1));
await b.close();
