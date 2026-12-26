import { chromium } from 'playwright';
import fs from 'fs';
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,
  storageState:{cookies:[
    {name:'pharma_session',value:cashier,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
    {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
const p=await c.newPage();
p.on('console',m=>console.log('CONSOLE',m.type(),m.text().slice(0,120)));
p.on('pageerror',e=>console.log('PAGEERROR',String(e).slice(0,200)));
const r=await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded',timeout:60000});
console.log('status',r.status(),'url',p.url());
await p.waitForTimeout(2500);
console.log('url now',p.url());
console.log('has key', await p.evaluate(()=>!!document.querySelector('[data-testid="pos-shift-open"]')));
console.log('cookies', (await c.cookies()).map(x=>x.name+'='+x.value.slice(0,6)));
await b.close();
