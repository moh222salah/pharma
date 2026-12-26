import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const b=await chromium.launch();
for (const [who,token] of [['cashier',cashier],['owner',owner]]) {
  const c=await b.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:2,storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(()=>{try{localStorage.setItem('pharma-theme','light');}catch(e){}});
  const p=await c.newPage();
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(1500);
  const t=p.locator('[data-testid=pos-cart-toggle]');
  if (await t.count()) { await t.first().click({force:true}).catch(()=>{}); await p.waitForTimeout(800); }
  const info=await p.evaluate(()=>({denied:document.querySelector('[data-testid=pos-rx-denied]')?.textContent.trim()??null, rxNo:!!document.querySelector('[data-testid=pos-rx-no]'), rxDoc:!!document.querySelector('[data-testid=pos-rx-doctor]')}));
  console.log(who, JSON.stringify(info));
  const panel=p.locator('aside, [data-testid=pos-cart-panel]').first();
  await p.screenshot({path:`/downloads/shots/RX-${who}.png`});
  await c.close();
}
await b.close();
