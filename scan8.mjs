import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch({args:['--enable-blink-features=BarcodeDetector','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture=/tmp/feed-big.y4m']});
const c=await b.newContext({viewport:{width:390,height:844},locale:'ar-EG',permissions:['camera']});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const p=await c.newPage();
const errs=[]; p.on('console',m=>{if(m.text().includes('[scan]')||m.type()==='error')errs.push(m.type()+':'+m.text().slice(0,160));});
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1200);
console.log('BarcodeDetector?', await p.evaluate(()=>typeof (window).BarcodeDetector));
await p.click('[data-testid="pos-scan-open"]',{force:true});
await p.waitForTimeout(4000);
console.log('after 4s', JSON.stringify(await p.evaluate(()=>({
  read:document.querySelector('[data-testid="scan-read"]')?.innerText.replace(/\n/g,' ')??null,
  video:!!document.querySelector('[data-testid="scan-video"]'),
  sheet:!!document.querySelector('[data-testid="scan-sheet"]')
}))));
console.log('errs', errs.slice(0,5));
await b.close();
