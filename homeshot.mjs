import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const CASHIER_ID='91a87b56-7901-4775-a0d2-313631d35d23';
const b=await chromium.launch();
for (const theme of ['light','dark']) {
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}},theme);
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.context().addCookies([{name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);
  await p.goto('http://localhost:3100/ar/today',{waitUntil:'domcontentloaded'});
  await p.waitForTimeout(800);
  await p.evaluate(async(id)=>{await fetch(`/api/users/${id}/impersonate`,{method:'POST'});},CASHIER_ID);
  await p.goto('http://localhost:3100/ar/today',{waitUntil:'domcontentloaded',timeout:60000});
  await p.waitForTimeout(2500);
  const info=await p.evaluate(()=>{
    const t=document.body.innerText.replace(/\n+/g,' | ');
    return {head:t.slice(0,420), overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
      chips:[...document.querySelectorAll('.hero-chip')].map(x=>x.innerText.replace(/\n/g,' ')),
      sections:[...document.querySelectorAll('section h2')].map(h=>h.innerText)};
  });
  console.log(theme, JSON.stringify(info), 'errs', errs.length);
  await p.screenshot({path:`/downloads/shots/HOME-cashier-${theme}-390.png`, fullPage:true});
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded'});
  await p.waitForTimeout(2500);
  await p.click('[data-testid="pos-shift-open"]');
  await p.waitForTimeout(700);
  const sh=await p.evaluate(()=>{const s=document.querySelector('[data-testid="shift-sheet"]');return s?s.innerText.replace(/\n+/g,' | ').slice(0,220):null;});
  console.log('sheet',theme, sh);
  await p.screenshot({path:`/downloads/shots/SHEET-open-${theme}-390.png`});
  await c.close();
}
await b.close();
