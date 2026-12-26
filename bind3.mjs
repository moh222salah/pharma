import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const B='http://localhost:3100', out='/downloads/shots/', CODE='6224000738884';
const b=await chromium.launch(); const r={};
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const p=await c.newPage();
const scan = async () => { await p.click('h1',{force:true}).catch(()=>{}); await p.keyboard.type(CODE,{delay:10}); await p.keyboard.press('Enter'); await p.waitForTimeout(900); };
await p.goto(B+'/ar/products',{waitUntil:'networkidle'}); await p.waitForTimeout(1400);
// another branch: switch through the header branch control if present
r.branchBefore=await p.evaluate(()=>document.querySelector('[data-testid="branch-switcher"]')?.textContent?.trim().slice(0,40)??null);
const sw=await p.$('[data-testid="branch-switcher"]');
if (sw){ await sw.click({force:true}); await p.waitForTimeout(600);
  const opts=await p.$$('[data-testid^="branch-option-"]');
  r.branchOptions=opts.length;
  if(opts.length){ await opts[0].click({force:true}); await p.waitForTimeout(1800); }
  r.branchAfter=await p.evaluate(()=>document.querySelector('[data-testid="branch-switcher"]')?.textContent?.trim().slice(0,40)??null);
}
await scan();
r.otherBranch=await p.evaluate(()=>({note:document.querySelector('[data-testid="products-scan-note"]')?.textContent?.slice(0,60)??null,
  editor:!!document.querySelector('[data-testid^="catalogue-order-"]')}));
await p.screenshot({path:out+'BIND-4-branch-390.png'});
// offline: the catalogue is already on the device
await c.setOffline(true);
await p.waitForTimeout(400);
await scan();
r.offline=await p.evaluate(()=>({note:document.querySelector('[data-testid="products-scan-note"]')?.textContent?.slice(0,60)??null,
  editor:!!document.querySelector('[data-testid^="catalogue-order-"]'), online:navigator.onLine}));
await p.screenshot({path:out+'BIND-5-offline-390.png'});
await c.setOffline(false); await p.waitForTimeout(800);
await scan();
r.backOnline=await p.evaluate(()=>({note:document.querySelector('[data-testid="products-scan-note"]')?.textContent?.slice(0,60)??null, editor:!!document.querySelector('[data-testid^="catalogue-order-"]'), online:navigator.onLine}));
console.log(JSON.stringify(r,null,1)); await b.close();
