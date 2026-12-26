import { chromium } from 'playwright';
import fs from 'fs';
const token=fs.readFileSync('/tmp/tok-moh222salah','utf8').trim();
const b=await chromium.launch();
for (const w of [360,390]) {
  const c=await b.newContext({viewport:{width:w,height:844},deviceScaleFactor:3,storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  const p=await c.newPage();
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:60000}); await p.waitForTimeout(1200);
  const rail=p.locator('.pos-hero').first();
  await rail.screenshot({path:`/downloads/shots/RAIL-${w}.png`});
  const dims=await p.evaluate(()=>[...document.querySelectorAll('.pos-hero .pos-rail-tools button')].map(b=>({id:b.getAttribute('data-testid'),w:Math.round(b.getBoundingClientRect().width),h:Math.round(b.getBoundingClientRect().height),fs:getComputedStyle(b).fontSize})));
  console.log(w,JSON.stringify(dims));
  await c.close();
}
await b.close();
