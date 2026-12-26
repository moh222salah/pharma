import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:2,storageState:{cookies:[{name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
await c.addInitScript(()=>{try{localStorage.setItem('pharma-theme','light');}catch(e){}});
const p=await c.newPage();
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(1800);
await p.locator('[data-testid=pos-search]').first().fill('لاريفكس');
await p.waitForTimeout(1200);
const card=p.locator('[data-testid=pos-product-PH-000134]').first();
let n=0; for (let i=0;i<4 && n===0;i++){ await card.click({force:true}).catch(()=>{}); await p.waitForTimeout(900); n=Number((await p.locator('[data-testid=pos-cart-count]').first().textContent().catch(()=>'0'))||0); }
const t=p.locator('[data-testid=pos-cart-toggle]'); if (await t.count()) { await t.first().click({force:true}).catch(()=>{}); await p.waitForTimeout(700); }
await p.locator('[data-testid=pos-hold]').click();
await p.waitForTimeout(700);
// hold a second one so the list reads as a queue
await p.locator('[data-testid=pos-search]').first().fill('فينادون');
await p.waitForTimeout(1100);
await p.locator('[data-testid^="pos-product-"]').first().click({force:true}).catch(()=>{});
await p.waitForTimeout(800);
if (await p.locator('[data-testid=pos-hold]').count()) { await p.locator('[data-testid=pos-hold]').click(); await p.waitForTimeout(600); }
const held=await p.evaluate(()=>document.querySelector('[data-testid=pos-held-list]')?.innerText.replace(/\n/g,' | '));
console.log('held list:', held);
const panel=p.locator('[data-testid=pos-held-list]').first();
await panel.screenshot({path:'/downloads/shots/HOLD-list.png'});
await p.screenshot({path:'/downloads/shots/HOLD-cart.png'});
await b.close();
