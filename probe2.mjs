import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,
  storageState:{cookies:[{name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]}});
const p=await c.newPage();
await p.goto('http://localhost:3100/ar/shifts',{waitUntil:'domcontentloaded',timeout:60000});
await p.waitForTimeout(2000);
const out=await p.evaluate(()=>{
  const root=document.querySelector('.page-enter');
  return [...root.children].map((el,i)=>{const r=el.getBoundingClientRect();return {i,cls:(el.className||'').toString().slice(0,70),tag:el.tagName,
    top:Math.round(r.top),h:Math.round(r.height),txt:(el.innerText||'').replace(/\s+/g,' ').slice(0,80)};});
});
console.log(JSON.stringify(out,null,1));
await b.close();
