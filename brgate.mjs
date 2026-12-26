import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const b=await chromium.launch();
const mk=async(tok)=>{
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,
    storageState:{cookies:[
      {name:'pharma_session',value:tok,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
      {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:90000});
  await p.waitForTimeout(900);
  return {c,p,errs};
};
{
  const {c,p,errs}=await mk(owner);
  await p.locator('[data-testid="header-brand"]').first().click();
  await p.waitForTimeout(700);
  console.log('OWNER dialogs',await p.evaluate(()=>document.querySelectorAll('[role="dialog"]').length),'errs',errs.length);
  await p.screenshot({path:'/downloads/shots/BR-owner-dialog-390.png'});
  await c.close();
}
{
  const {c,p,errs}=await mk(cashier);
  const tag=await p.evaluate(()=>document.querySelector('[data-testid="header-brand"]')?.tagName);
  await p.locator('[data-testid="header-brand"]').first().click({force:true}).catch(()=>{});
  await p.waitForTimeout(700);
  const st=await p.evaluate(()=>({dialogs:document.querySelectorAll('[role="dialog"]').length,
    api:null}));
  const api=await p.evaluate(async()=>{const r=await fetch('/api/branches');const j=await r.json();return {status:r.status, count:(j.branches||[]).length, can_manage:j.can_manage};});
  console.log('CASHIER brandTag',tag,'dialogs',st.dialogs,'api',JSON.stringify(api),'errs',errs.length);
  await p.screenshot({path:'/downloads/shots/BR-cashier-nothing-390.png'});
  await c.close();
}
await b.close();
