import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const CASHIER_ID='91a87b56-7901-4775-a0d2-313631d35d23';
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,
  storageState:{cookies:[
    {name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
    {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
const p=await c.newPage();
p.on('pageerror',e=>console.log('PAGEERROR',String(e).slice(0,160)));
await p.goto('http://localhost:3100/ar/today',{waitUntil:'domcontentloaded',timeout:60000});
await p.waitForTimeout(1200);
const imp=await p.evaluate(async(id)=>{const r=await fetch(`/api/users/${id}/impersonate`,{method:'POST'});return r.status;},CASHIER_ID);
console.log('impersonate', imp);
const me=await p.evaluate(async()=>{const r=await fetch('/api/auth/me',{cache:'no-store'});return {s:r.status, t:(await r.text()).slice(0,200)};});
console.log('ME', JSON.stringify(me));
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded',timeout:60000});
await p.waitForTimeout(3000);
const d=await p.evaluate(()=>({hero:(document.querySelector('.phx')||{}).innerText?.replace(/\n+/g,' | ').slice(0,160),
  keys:document.querySelectorAll('[data-testid="pos-shift-open"]').length,
  html:(document.querySelector('.phx-info')||{}).outerHTML?.slice(0,400)}));
console.log('POS', JSON.stringify(d,null,1));
await b.close();
