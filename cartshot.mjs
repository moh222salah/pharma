import { chromium } from 'playwright';
import fs from 'fs';
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch();
for (const [who,token] of [['cashier',cashier],['owner',owner]]) {
  const c=await b.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:2,storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(()=>{try{localStorage.setItem('pharma-theme','light');}catch(e){}});
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(1200);
  await p.locator('[data-testid=pos-search]').first().fill('لاريفكس');
  await p.waitForTimeout(1000);
  await p.locator('[data-testid=pos-product-PH-000134]').first().click();
  await p.waitForTimeout(900);
  const denied=await p.locator('[data-testid^="pos-batch-denied-"]').count();
  const picker=await p.locator('select[data-testid^="pos-batch-"]').count();
  const opts=await p.evaluate(()=>[...document.querySelectorAll('select[data-testid^="pos-batch-"] option')].map(o=>({t:o.textContent.trim(),dis:o.disabled})));
  console.log(who,'denied',denied,'picker',picker,'options',JSON.stringify(opts).slice(0,400),'errs',errs.length);
  const line=p.locator('ul').filter({has:p.locator('[data-testid^="pos-batch-denied-"], select[data-testid^="pos-batch-"]')}).first();
  if (await line.count()) await line.screenshot({path:`/downloads/shots/CART-${who}.png`});
  else await p.screenshot({path:`/downloads/shots/CART-${who}.png`});
  await c.close();
}
await b.close();
