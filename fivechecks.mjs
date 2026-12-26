import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const pharm=fs.readFileSync('/tmp/tok-qa-pharm','utf8').trim();
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const B='http://localhost:3100';
const b=await chromium.launch();
const mk=async(token,w=1440)=>{const c=await b.newContext({viewport:{width:w,height:1000},deviceScaleFactor:2,storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});await c.addInitScript(()=>{try{localStorage.setItem('pharma-theme','light');}catch(e){}});return c;};
// 1 + 2: the users screen and the matrix for the pharmacist
{
  const c=await mk(owner); const p=await c.newPage();
  await p.goto(B+'/ar/users',{waitUntil:'networkidle',timeout:60000}); await p.waitForTimeout(800);
  const row=p.locator('tr',{hasText:'pharmacist@pharma.local'}).first();
  console.log('CHECK 1 users row:', (await row.innerText()).replace(/\s+/g,' ').slice(0,120));
  await row.locator('[data-testid^="edit-perms-"]').first().click(); await p.waitForTimeout(600);
  const head=await p.locator('[data-testid=perm-modal] h2').first().innerText();
  const pending=await p.locator('.perm-pending').count();
  const counts=await p.evaluate(()=>[...document.querySelectorAll('[data-testid^="perm-count-"]')].map(e=>e.textContent.trim()));
  console.log('CHECK 2 matrix head:', head, '| pending chips:', pending, '| groups:', JSON.stringify(counts));
  await p.locator('[data-testid=perm-modal]').screenshot({path:'/downloads/shots/FIVE-matrix.png'});
  await c.close();
}
// 4: the denied lines for a cashier at the till
{
  const c=await mk(cashier); const p=await c.newPage();
  await p.goto(B+'/ar/pos',{waitUntil:'networkidle',timeout:60000}); await p.waitForTimeout(1600);
  await p.locator('[data-testid=pos-search]').first().fill('لاريفكس'); await p.waitForTimeout(1000);
  const card=p.locator('[data-testid=pos-product-PH-000134]').first();
  let n=0; for (let i=0;i<4 && !n;i++){ await card.click({force:true}).catch(()=>{}); await p.waitForTimeout(800); n=Number((await p.locator('[data-testid=pos-cart-count]').first().textContent().catch(()=>'0'))||0); }
  const t=p.locator('[data-testid=pos-cart-toggle]'); if (await t.count()) { await t.first().click({force:true}).catch(()=>{}); await p.waitForTimeout(700); }
  const denied=await p.evaluate(()=>({rx:!!document.querySelector('[data-testid=pos-rx-denied]'), hold:!!document.querySelector('[data-testid=pos-hold-denied]'), batch:document.querySelector('[data-testid^=pos-batch-denied-]')?.textContent.trim()??null}));
  console.log('CHECK 4 cashier denied lines:', JSON.stringify(denied));
  await c.close();
}
// 3 + 5: the pharmacist's register
{
  const c=await mk(pharm); const p=await c.newPage();
  await p.goto(B+'/ar/controlled',{waitUntil:'networkidle',timeout:60000}); await p.waitForTimeout(800);
  console.log('CHECK 5 register rows visible to the pharmacist:', await p.locator('[data-table=controlled] tbody tr').count());
  await c.close();
}
await b.close();
