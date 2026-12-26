import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const CASHIER_ID='91a87b56-7901-4775-a0d2-313631d35d23';
const b=await chromium.launch();
for (const theme of ['light','dark']) {
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});   // cold: no storage, no cache
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}},theme);
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.context().addCookies([{name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);
  await p.goto('http://localhost:3100/ar/today',{waitUntil:'domcontentloaded'});
  await p.waitForTimeout(700);
  await p.evaluate(async(id)=>{await fetch(`/api/users/${id}/impersonate`,{method:'POST'});},CASHIER_ID);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded',timeout:60000});
  await p.waitForTimeout(3000);
  const one=await p.evaluate(()=>({key:document.querySelectorAll('[data-testid="pos-shift-open"]').length,
    hero:(document.querySelector('.phx-status')||{}).innerText?.replace(/\n/g,' ').slice(0,80),
    sw:!!navigator.serviceWorker.controller, overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth}));
  await p.click('[data-testid="pos-shift-open"]');
  await p.waitForTimeout(700);
  const sheet=await p.evaluate(()=>{const s=document.querySelector('[data-testid="shift-sheet"]');
    return {text:s?s.innerText.replace(/\n+/g,' | ').slice(0,240):null,
      confirmClose:!!document.querySelector('[data-testid="shift-sheet-confirm-close"]'),
      counted:!!document.querySelector('[data-testid="shift-sheet-counted"]')};});
  await p.screenshot({path:`/downloads/shots/COLD-sheet-${theme}-390.png`});
  console.log(theme, JSON.stringify({one, sheet, errs:errs.length}));
  await c.close();
}
await b.close();
