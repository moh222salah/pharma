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
  await p.waitForTimeout(1800);
  await p.locator('[data-testid=pos-search]').first().fill('لاريفكس');
  await p.waitForTimeout(1200);
  const card=p.locator('[data-testid=pos-product-PH-000134]').first();
  let n=0;
  for (let i=0;i<4 && n===0;i++){ await card.click({force:true}).catch(()=>{}); await p.waitForTimeout(900); n=Number((await p.locator('[data-testid=pos-cart-count]').first().textContent().catch(()=>'0'))||0); }
  const t=p.locator('[data-testid=pos-cart-toggle]'); if (await t.count()) { await t.first().click({force:true}).catch(()=>{}); await p.waitForTimeout(700); }
  const before=await p.evaluate(()=>({cartCount:document.querySelector('[data-testid=pos-cart-count]')?.textContent.trim(), hold:!!document.querySelector('[data-testid=pos-hold]'), denied:document.querySelector('[data-testid=pos-hold-denied]')?.textContent.trim()??null}));
  if (before.hold) { await p.locator('[data-testid=pos-hold]').click(); await p.waitForTimeout(600); }
  const after=await p.evaluate(()=>({cartCount:document.querySelector('[data-testid=pos-cart-count]')?.textContent.trim(), held:document.querySelector('[data-testid=pos-held-list]')?.innerText.replace(/\n/g,' | ')??null, stored:(localStorage.getItem('pharma-held')||'').length}));
  await p.screenshot({path:`/downloads/shots/HELD-${who}.png`});
  if (after.held) { await p.locator('[data-testid^=pos-resume-]').first().click(); await p.waitForTimeout(600); }
  const resumed=await p.evaluate(()=>({cartCount:document.querySelector('[data-testid=pos-cart-count]')?.textContent.trim(), held:!!document.querySelector('[data-testid=pos-held-list]')}));
  console.log(who, JSON.stringify({before, after, resumed}));
  await p.screenshot({path:`/downloads/shots/HOLD-${who}.png`});
  await c.close();
}
await b.close();
