import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const p=await c.newPage();
await p.goto('http://localhost:3100/ar/import',{waitUntil:'networkidle'}).catch(async()=>{await p.goto('http://localhost:3100/ar/settings/import',{waitUntil:'networkidle'});});
await p.waitForTimeout(1200);
const has=await p.evaluate(()=>!!document.querySelector('[data-supplier-import]'));
console.log('panel', has, 'url', p.url());
if (has){
  await p.setInputFiles('[data-supplier-file]','/tmp/dist3.csv');
  await p.click('[data-supplier-dry]');
  await p.waitForTimeout(1500);
  console.log('report', JSON.stringify(await p.evaluate(()=>document.querySelector('[data-supplier-report]')?.innerText.replace(/\n/g,' | '))));
  console.log('refused', JSON.stringify(await p.evaluate(()=>document.querySelector('[data-supplier-refused]')?.innerText.replace(/\n/g,' / '))));
  console.log('sum', JSON.stringify(await p.evaluate(()=>document.querySelector('[data-supplier-sum]')?.innerText)));
  const el=await p.$('[data-supplier-import]'); await el.scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
  await el.screenshot({path:'/downloads/shots/IMP2-supplier-390.png'});
}
await b.close();
