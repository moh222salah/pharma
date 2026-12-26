import { chromium } from 'playwright';
import fs from 'fs';
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,storageState:{cookies:[{name:'pharma_session',value:cashier,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
const p=await c.newPage();
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(1200);
await p.locator('[data-testid=pos-search]').first().fill('لاريفكس');
await p.waitForTimeout(900);
const cards=await p.evaluate(()=>[...document.querySelectorAll('[data-testid]')].filter(e=>/pos-(item|card)/.test(e.getAttribute('data-testid'))).map(e=>e.getAttribute('data-testid')).slice(0,5));
console.log('cards', JSON.stringify(cards));
const first=await p.locator('[data-testid^="pos-item-"]').first();
if (await first.count()) { await first.click(); } else { await p.locator('[data-testid^="pos-card-"]').first().click(); }
await p.waitForTimeout(700);
const info=await p.evaluate(()=>{
  const ul=[...document.querySelectorAll('ul')].map(u=>({cls:u.className.slice(0,40), items:u.children.length, box:u.getBoundingClientRect().toJSON()})).filter(x=>x.items>0).slice(0,6);
  const denied=document.querySelectorAll('[data-testid^="pos-batch-denied-"]').length;
  const pickers=document.querySelectorAll('[data-testid^="pos-batch-"]').length;
  const cartCount=document.body.innerText.includes('في السلة');
  return {ul, denied, pickers, cartCount};
});
console.log(JSON.stringify(info).slice(0,900));
await p.screenshot({path:'/downloads/shots/CART-diag.png',fullPage:true});
await b.close();
