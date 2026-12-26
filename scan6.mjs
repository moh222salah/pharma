import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch(); const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const p=await c.newPage(); await p.goto('http://localhost:3100/ar/products',{waitUntil:'networkidle'}); await p.waitForTimeout(1200);
await p.click('h1').catch(()=>{});
await p.keyboard.type('6224000738884',{delay:12}); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
console.log(JSON.stringify(await p.evaluate(()=>({
  dialog: !!document.querySelector('[role="dialog"]'),
  line: document.querySelector('[data-testid="product-scan-note"]')?.textContent?.trim() ?? null,
  barcodeFilled: [...document.querySelectorAll('input')].some(i=>i.value==='6224000738884'),
})),null,1));
await p.screenshot({path:'/downloads/shots/SCAN6-unknown-390.png'});
await b.close();
