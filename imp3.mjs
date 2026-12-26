import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch(); const out='/downloads/shots/';
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const p=await c.newPage();
await p.goto('http://localhost:3100/ar/products',{waitUntil:'networkidle'}); await p.waitForTimeout(1400);
await p.click('h1',{force:true}).catch(()=>{});
await p.keyboard.type('6224000730001',{delay:10}); await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
const r=await p.evaluate(()=>{
  const card=document.querySelector('[data-testid^="catalogue-card-"]');
  const note=document.querySelector('[data-testid="products-scan-note"]')?.textContent;
  const row=document.querySelector('[data-testid="catalogue-card-6224000730001"]');
  return {note, cardFound:!!row, editorOpen:!!row?.querySelector('[data-testid^="catalogue-order-"]'),
    priceText: row?.innerText.replace(/\n/g,' | ').slice(0,140)};
});
console.log(JSON.stringify(r,null,1));
const row=await p.$('[data-testid="catalogue-card-6224000730001"]');
if(row){ await row.scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await p.screenshot({path:out+'IMP3-scan-imported-390.png'}); }
await b.close();
