import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const b=await chromium.launch();
for (const [who,token] of [['owner',owner],['cashier',cashier]]) {
  const c=await b.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:2,storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(()=>{try{localStorage.setItem('pharma-theme','light');}catch(e){}});
  const p=await c.newPage();
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(2000);
  await p.locator('[data-testid=pos-search]').first().fill('PH-000134');
  await p.waitForTimeout(1500);
  const card=p.locator('[data-testid=pos-product-PH-000134]').first();
  for (let i=0;i<3;i++) {
    await card.click({force:true}).catch(()=>{});
    await p.waitForTimeout(800);
    const n=Number((await p.locator('[data-testid=pos-cart-count]').first().textContent().catch(()=>'0'))||0);
    if (n>0) break;
  }
  const n=await p.locator('[data-testid=pos-cart-count]').first().textContent().catch(()=>'?');
  console.log(who,'count',n);
  const t=p.locator('[data-testid=pos-cart-toggle]');
  if (await t.count()) { await t.first().click({force:true}).catch(()=>{}); await p.waitForTimeout(900); }
  const info=await p.evaluate(()=>({denied:[...document.querySelectorAll('[data-testid^="pos-batch-denied-"]')].map(e=>e.textContent.trim()), pickers:document.querySelectorAll('select[data-testid^="pos-batch-"]').length, opts:[...document.querySelectorAll('select[data-testid^="pos-batch-"] option')].map(o=>o.textContent.trim()+(o.disabled?' [disabled]':''))}));
  console.log(who,JSON.stringify(info));
  await p.screenshot({path:`/downloads/shots/CART3-${who}.png`});
  await c.close();
}
await b.close();
