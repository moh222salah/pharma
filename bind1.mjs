import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const B='http://localhost:3100', out='/downloads/shots/';
const CODE='6224000738884';
const b=await chromium.launch(); const r={};
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const p=await c.newPage();
const scan = async () => { await p.click('h1',{force:true}).catch(()=>{}); await p.keyboard.type(CODE,{delay:10}); await p.keyboard.press('Enter'); await p.waitForTimeout(900); };

// 1. unknown code opens the form with the code and the line
await p.goto(B+'/ar/products',{waitUntil:'networkidle'}); await p.waitForTimeout(1200);
await scan();
r.step1=await p.evaluate(()=>({dialog:!!document.querySelector('[role="dialog"]'),
  line:(document.querySelector('[data-testid="product-scan-note"]')?.textContent||'').slice(0,60),
  code:[...document.querySelectorAll('input')].some(i=>i.value==='6224000738884')}));
await p.screenshot({path:out+'BIND-1-form-390.png'});

// 2. save with the name and price from the carton
const inputs = await p.$$('input');
for (const i of inputs) { const al = await i.getAttribute('aria-label'); if (al==='الاسم بالعربية') await i.fill('Cal Oley Suspension'); }
for (const i of inputs) { const al = await i.getAttribute('aria-label'); if (al==='السعر'||al==='price') await i.fill('60'); }
await p.click('button[type="submit"]',{force:true}).catch(()=>{});
await p.waitForTimeout(2500);
r.step2=await p.evaluate(()=>({dialog:!!document.querySelector('[role="dialog"]'), toast:document.body.innerText.includes('Cal Oley')}));
await p.screenshot({path:out+'BIND-2-saved-390.png'});

// 3. next scan opens that item
await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(1500);
await scan();
r.step3=await p.evaluate(()=>({note:document.querySelector('[data-testid="products-scan-note"]')?.textContent?.slice(0,50)??null,
  editor:!!document.querySelector('[data-testid^="catalogue-order-"]'), dialog:!!document.querySelector('[role="dialog"]')}));
await p.screenshot({path:out+'BIND-3-rescan-390.png'});
console.log(JSON.stringify(r,null,1));
await b.close();
