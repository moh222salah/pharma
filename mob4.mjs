import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const CASHIER_ID='91a87b56-7901-4775-a0d2-313631d35d23';
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
const p=await c.newPage();
await p.context().addCookies([{name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);
await p.goto('http://localhost:3100/ar/today',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(700);
await p.evaluate(async(id)=>{await fetch(`/api/users/${id}/impersonate`,{method:'POST'});},CASHIER_ID);
for (const path of ['/ar/today','/ar/sales','/ar/shifts']) {
  await p.goto('http://localhost:3100'+path,{waitUntil:'domcontentloaded',timeout:60000});
  await p.waitForTimeout(1500);
  const list=await p.evaluate(()=>[...document.querySelectorAll('button,a,[role="button"],input,select')].filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.height>0&&(b.height<44||b.width<44);}).map(e=>{const b=e.getBoundingClientRect();return {tag:e.tagName, cls:(e.className||'').toString().slice(0,50), test:e.getAttribute('data-testid'), w:Math.round(b.width), h:Math.round(b.height), txt:(e.innerText||e.value||'').slice(0,24)};}));
  console.log(path, JSON.stringify(list));
}
await b.close();
