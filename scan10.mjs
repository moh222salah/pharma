import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch({args:['--use-fake-device-for-media-stream']});
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const p=await c.newPage();
await p.goto('http://localhost:3100/ar/products',{waitUntil:'networkidle'}); await p.waitForTimeout(1200);
await p.click('[data-testid="products-scan-open"]',{force:true}); await p.waitForTimeout(1500);
console.log(JSON.stringify(await p.evaluate(()=>({failed:document.querySelector('[data-testid="scan-failed"]')?.innerText.replace(/\n/g,' ')??null,
 retry:!!document.querySelector('[data-testid="scan-retry"]')}))));
await p.screenshot({path:'/downloads/shots/SCAN10-denied-390.png'});
await b.close();
