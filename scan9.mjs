import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const out='/downloads/shots/';
const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture=/tmp/feed-blank.y4m']});
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG',permissions:['camera']});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const p=await c.newPage();
await p.goto('http://localhost:3100/ar/products',{waitUntil:'networkidle'}); await p.waitForTimeout(1400);
// open the sheet from the items screen scan button
await p.click('[data-testid="products-scan-open"]',{force:true});
await p.waitForTimeout(1200);
await p.screenshot({path:out+'SCAN9-idle-390.png'});
await p.click('[data-testid="scan-manual-open"]',{force:true}); await p.waitForTimeout(400);
await p.fill('[data-testid="scan-manual-input"]','6224009387069');
await p.click('[data-testid="scan-manual-send"]',{force:true});
await p.waitForTimeout(250);
await p.screenshot({path:out+'SCAN9-read-390.png'});
await p.waitForTimeout(1400);
const r={};
r.unknown=await p.evaluate(()=>({
  formOpen:!!document.querySelector('[role="dialog"]'),
  barcodeValue:[...document.querySelectorAll('[role="dialog"] input')].map(i=>i.value).filter(v=>/\d{8,}/.test(v)),
  line:document.querySelector('[data-testid="product-scan-note"]')?.textContent?.slice(0,30)??null}));
await p.screenshot({path:out+'SCAN9-unknown-390.png'});
// known code path
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
await p.click('[data-testid="products-scan-open"]',{force:true}); await p.waitForTimeout(900);
await p.click('[data-testid="scan-manual-open"]',{force:true}); await p.waitForTimeout(300);
await p.fill('[data-testid="scan-manual-input"]','6221031001234');
await p.click('[data-testid="scan-manual-send"]',{force:true}); await p.waitForTimeout(1800);
r.known=await p.evaluate(()=>({note:document.querySelector('[data-testid="products-scan-note"]')?.textContent?.slice(0,50)??null,
  editor:!!document.querySelector('[data-testid^="catalogue-order-"]')}));
await p.screenshot({path:out+'SCAN9-known-390.png'});
console.log(JSON.stringify(r,null,1));
await b.close();
