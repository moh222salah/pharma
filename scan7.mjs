import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const out='/downloads/shots/';
const feed = process.argv[2] || '/tmp/feed-barcode.y4m';
const b=await chromium.launch({args:[
  '--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',
  `--use-file-for-fake-video-capture=${feed}`]});
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG',
  permissions:['camera']});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const p=await c.newPage();
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
await p.click('[data-testid="pos-scan-open"]',{force:true});
await p.waitForTimeout(1200);
await p.screenshot({path:out+`SCAN7-${process.argv[3]||'sheet'}-390.png`});
console.log(JSON.stringify(await p.evaluate(()=>{
  const v=document.querySelector('[data-testid="scan-video"]');
  return {sheet:!!document.querySelector('[data-testid="scan-sheet"]'),
    videoReady: v? (v.videoWidth>0):null, videoSize:v?`${v.videoWidth}x${v.videoHeight}`:null,
    read:document.querySelector('[data-testid="scan-read"]')?.innerText.replace(/\n/g,' '),
    failed:document.querySelector('[data-testid="scan-failed"]')?.innerText.slice(0,60)??null,
    window:!!document.querySelector('[data-testid="scan-window"]'),
    controls:[...document.querySelectorAll('.scan-ctl')].map(e=>e.innerText.replace(/\n/g,' '))};
})));
await b.close();
