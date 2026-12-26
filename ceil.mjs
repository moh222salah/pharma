import { chromium } from 'playwright';
import fs from 'fs';
const b=await chromium.launch();
for (const who of ['manager1','moh222salah']) {
  const token=fs.readFileSync(`/tmp/tok-${who}`,'utf8').trim();
  const c=await b.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:2,
    storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  const p=await c.newPage();
  await p.goto('http://localhost:3100/ar/users',{waitUntil:'networkidle',timeout:60000});
  const btns=await p.$$('table button');
  let opened=false;
  for (const btn of btns) {
    const txt=(await btn.innerText().catch(()=>'')).trim();
    const aria=await btn.getAttribute('aria-label');
    if (txt.includes('صلاحيات') || (aria||'').includes('صلاحيات')) { await btn.click(); opened=true; break; }
  }
  if (!opened) { const all=await p.$$('button'); for (const btn of all){const txt=(await btn.innerText().catch(()=>'')).trim(); if(txt.includes('صلاحيات')){await btn.click(); opened=true;break;}} }
  await p.waitForSelector('[data-testid="perm-modal"]',{timeout:8000}).catch(()=>{});
  await p.waitForTimeout(600);
  const panel=await p.$('[data-testid="perm-modal"]');
  console.log(who,'opened',!!panel);
  if (panel) await panel.screenshot({path:`/downloads/shots/CEIL-${who}.png`});
  await c.close();
}
await b.close();
