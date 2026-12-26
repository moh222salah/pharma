import { chromium } from 'playwright';
import fs from 'fs';
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch();
for (const [who,token] of [['cashier',cashier],['owner',owner]]) {
  const c=await b.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:2,storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(()=>{try{localStorage.setItem('pharma-theme','light');}catch(e){}});
  const p=await c.newPage();
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(1200);
  await p.locator('[data-testid=pos-search]').first().fill('لاريفكس');
  await p.waitForTimeout(1000);
  await p.locator('[data-testid=pos-product-PH-000134]').first().click();
  await p.waitForTimeout(700);
  const cnt=await p.locator('[data-testid=pos-cart-count]').first().textContent().catch(()=>null);
  console.log(who,'cart-count',cnt);
  // open the cart if it is a drawer
  const toggle=p.locator('[data-testid=pos-cart-toggle]');
  if (await toggle.count()) { await toggle.first().click().catch(()=>{}); await p.waitForTimeout(700); }
  const info=await p.evaluate(()=>({denied:document.querySelectorAll('[data-testid^="pos-batch-denied-"]').length, pickers:document.querySelectorAll('select[data-testid^="pos-batch-"]').length, cartUl:[...document.querySelectorAll('ul')].filter(u=>u.querySelector('[data-testid^="pos-batch"],input[type=number]')).map(u=>u.children.length)}));
  console.log(who,JSON.stringify(info));
  await p.screenshot({path:`/downloads/shots/CART2-${who}.png`});
  await c.close();
}
await b.close();
