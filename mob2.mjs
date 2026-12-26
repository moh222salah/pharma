import { chromium } from 'playwright';
import fs from 'fs';
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
const p=await c.newPage();
await p.context().addCookies([
  {name:'pharma_session',value:cashier,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
  {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded',timeout:60000});
await p.waitForTimeout(2500);
const m=await p.evaluate(()=>{
  const r=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return {top:Math.round(b.top),bottom:Math.round(b.bottom),h:Math.round(b.height)};};
  return {phx:r('.phx'), field:r('.phx-field'), row:r('.phx-row'), search:r('.phx-search'),
    header:r('header'), main:r('main'), firstCard:r('.pos-card'), dock:r('.dock'), vh:window.innerHeight};
});
console.log(JSON.stringify(m,null,1));
await b.close();
