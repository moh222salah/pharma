import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch();
{
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,
    storageState:{cookies:[{name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:90000});
  await p.waitForTimeout(900);
  await p.locator('[data-testid="header-brand"]').first().click({force:true}).catch(()=>{});
  await p.waitForTimeout(600);
  const dialogs=await p.evaluate(()=>document.querySelectorAll('[role="dialog"]').length);
  const hasPicker=await p.evaluate(()=>document.body.innerText.includes('كل الفروع'));
  console.log('phone 390 brandTap -> dialogs',dialogs,'branchWords',hasPicker,'errs',errs.length);
  await p.screenshot({path:'/downloads/shots/BR-lock-390.png'});
  await c.close();
}
{
  const c=await b.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:2,
    storageState:{cookies:[{name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  const p=await c.newPage();
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:90000});
  await p.waitForTimeout(700);
  await p.locator('[data-testid="header-brand-desktop"]').first().click({force:true}).catch(e=>console.log('click fail'));
  await p.waitForTimeout(800);
  console.log('desk 1440 picker dialog',await p.evaluate(()=>document.querySelectorAll('[role="dialog"]').length));
  await p.screenshot({path:'/downloads/shots/BR-desk-picker.png'});
  await c.close();
}
await b.close();
