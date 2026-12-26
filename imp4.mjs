import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch(); const out='/downloads/shots/';
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const p=await c.newPage();
await p.goto('http://localhost:3100/ar/products',{waitUntil:'networkidle'}); await p.waitForTimeout(1400);
await p.click('h1',{force:true}).catch(()=>{});
await p.keyboard.type('9990000001234',{delay:10}); await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
console.log('scan', JSON.stringify(await p.evaluate(()=>{
  const row=document.querySelector('[data-testid="catalogue-card-9990000001234"]');
  return {note:document.querySelector('[data-testid="products-scan-note"]')?.textContent?.slice(0,50)??null,
    found:!!row, editorOpen:!!row?.querySelector('[data-testid^="catalogue-order-"]'),
    text:row?.innerText.replace(/\n/g,' | ').slice(0,100)};
})));
const row=await p.$('[data-testid="catalogue-card-9990000001234"]');
if(row){await row.scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await p.screenshot({path:out+'IMP4-throwaway-390.png'});}
await b.close();
