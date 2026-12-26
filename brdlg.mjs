import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const b=await chromium.launch();
const mk=async()=>{
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,
    storageState:{cookies:[
      {name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
      {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:90000});
  await p.waitForTimeout(900);
  return {c,p,errs};
};
// 1. from the phone header
{
  const {c,p,errs}=await mk();
  await p.locator('[data-testid="header-brand"]').first().click();
  await p.waitForTimeout(700);
  const d=await p.evaluate(()=>({dialogs:document.querySelectorAll('[role="dialog"]').length, txt:(document.querySelector('[role="dialog"]')?.innerText||'').replace(/\n+/g,' | ').slice(0,160)}));
  const t=await p.evaluate(()=>{const el=document.querySelector('[data-testid="header-brand"]');const r=el.getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height)};});
  console.log('HEADER-TAP',JSON.stringify({...d, target:t, errs:errs.length}));
  await p.screenshot({path:'/downloads/shots/BR-dialog-header-390.png'});
  await c.close();
}
// 2. from the drawer
{
  const {c,p,errs}=await mk();
  await p.locator('[data-testid="header-menu"]').click();
  await p.waitForTimeout(600);
  const brand=await p.evaluate(()=>{const d=document.querySelector('[role="dialog"]'); const b=d?.querySelector('button'); return b?b.innerText.replace(/\n+/g,' | '):null;});
  await p.locator('[role="dialog"] button').first().click().catch(()=>{});
  await p.waitForTimeout(800);
  const d2=await p.evaluate(()=>({dialogs:document.querySelectorAll('[role="dialog"]').length, txt:(document.querySelectorAll('[role="dialog"]')[0]?.innerText||'').replace(/\n+/g,' | ').slice(0,160)}));
  console.log('DRAWER-TAP',JSON.stringify({brand, ...d2, errs:errs.length}));
  await p.screenshot({path:'/downloads/shots/BR-dialog-drawer-390.png'});
  await c.close();
}
await b.close();
