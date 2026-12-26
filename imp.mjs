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
await p.goto('http://localhost:3100/ar/today',{waitUntil:'domcontentloaded',timeout:60000});
await p.waitForTimeout(1500);
const imp=await p.evaluate(async(id)=>{const r=await fetch(`/api/users/${id}/impersonate`,{method:'POST'});return {s:r.status,b:await r.text()};},CASHIER_ID);
console.log('IMPERSONATE', imp.s, imp.b.slice(0,120));
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded',timeout:60000});
await p.waitForTimeout(2200);
const pos=await p.evaluate(()=>({key:!!document.querySelector('[data-testid="pos-shift-open"]'),
  keySize:(()=>{const k=document.querySelector('[data-testid="pos-shift-open"]');const r=k&&k.getBoundingClientRect();return r?[Math.round(r.width),Math.round(r.height)]:null;})(),
  banner:!!document.body.innerText.includes('أنت داخل كـ'),
  overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth}));
console.log('POS-as-impersonated-cashier', JSON.stringify(pos));
await p.screenshot({path:'/downloads/shots/IMP-pos-390.png'});
await p.goto('http://localhost:3100/ar/today',{waitUntil:'domcontentloaded',timeout:60000});
await p.waitForTimeout(1800);
const nav=await p.evaluate(()=>[...document.querySelectorAll('nav .nav-label')].map(x=>x.innerText));
console.log('NAV', JSON.stringify(nav));
await b.close();
