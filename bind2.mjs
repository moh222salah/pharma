import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const B='http://localhost:3100', out='/downloads/shots/', CODE='6224000738884';
const b=await chromium.launch(); const r={};
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const p=await c.newPage();
const scan = async () => { await p.click('h1',{force:true}).catch(()=>{}); await p.keyboard.type(CODE,{delay:10}); await p.keyboard.press('Enter'); await p.waitForTimeout(900); };
await p.goto(B+'/ar/products',{waitUntil:'networkidle'}); await p.waitForTimeout(1200);
await scan();
const fill=async(label,val)=>{ const el=p.locator(`input[aria-label="${label}"], select[aria-label="${label}"]`).first(); await el.fill(val).catch(async()=>{await el.selectOption(val).catch(()=>{});}); };
await fill('الاسم بالعربية','Cal Oley Suspension');
await fill('السعر','60');
r.typed=await p.evaluate(()=>[...document.querySelectorAll('[role="dialog"] input')].map(i=>({a:i.getAttribute('aria-label'),v:i.value})).filter(x=>x.v));
await p.locator('[role="dialog"] button.btn-primary').first().click({force:true});
await p.waitForTimeout(2600);
r.afterSave=await p.evaluate(()=>({note:(document.querySelector('[role="dialog"] [role="status"]')?.textContent||''), dialog:!!document.querySelector('[role="dialog"]')}));
await p.screenshot({path:out+'BIND-2-saved-390.png'});
// rescan after reload
await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(1600);
await scan();
r.rescan=await p.evaluate(()=>({note:document.querySelector('[data-testid="products-scan-note"]')?.textContent?.slice(0,60)??null,
  editor:!!document.querySelector('[data-testid^="catalogue-order-"]'), dialog:!!document.querySelector('[role="dialog"]')}));
await p.screenshot({path:out+'BIND-3-rescan-390.png'});
console.log(JSON.stringify(r,null,1));
await b.close();
