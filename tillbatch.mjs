import { chromium } from 'playwright';
import fs from 'fs';
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch();
for (const [who,token] of [['cashier',cashier],['owner',owner]]) {
  const c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(()=>{try{localStorage.setItem('pharma-theme','light');}catch(e){}});
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(1500);
  const search=p.locator('[data-testid=pos-search]').first();
  await search.fill('لاريفكس');
  await p.waitForTimeout(900);
  const first=p.locator('[data-testid^="pos-card-"]').first();
  const anyCard=p.locator('button').filter({hasText:'لاريفكس'}).first();
  try { await first.click({timeout:6000}); } catch { await anyCard.click({timeout:6000}); }
  await p.waitForTimeout(800);
  const denied=await p.locator('[data-testid^="pos-batch-denied-"]').count();
  const picker=await p.locator('[data-testid^="pos-batch-"]').count();
  const expiredOpts=await p.evaluate(()=>[...document.querySelectorAll('[data-testid^="pos-batch-"] option')].filter(o=>o.disabled).map(o=>o.textContent.trim()).slice(0,3));
  console.log(who,'denied-line',denied,'picker',picker,'expired options',JSON.stringify(expiredOpts),'errs',errs.length);
  await p.screenshot({path:`/downloads/shots/TILL-${who}-1440.png`,fullPage:false});
  await c.close();
}
await b.close();
