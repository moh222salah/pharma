import { chromium } from 'playwright';
const B='http://localhost:3100';
const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}});
await p.goto(B+'/ar/login'); await p.fill('input[name=email]','p0.owner@pharma.local');
await p.fill('input[name=password]',process.env.P0_OWNER_PASS); await p.click('button[type=submit]');
await p.waitForTimeout(2500);
for (const path of ['/ar/products','/ar/customers']) {
  await p.goto(B+path); await p.waitForTimeout(1800);
  const d=await p.evaluate(()=>{
    const cards=[...document.querySelectorAll('.stat, [class*=stat]')].slice(0,6).map(c=>c.innerText.replace(/\n/g,' | '));
    const ths=[...document.querySelectorAll('thead th')].map(t=>t.innerText.trim());
    const btns=[...document.querySelectorAll('main button, main a[role=button]')].slice(0,14).map(b=>(b.innerText||b.getAttribute('aria-label')||'').trim()).filter(Boolean);
    return {h1:document.querySelector('h1')?.innerText, cards, ths, btns};
  });
  console.log(path, JSON.stringify(d,null,1));
}
await b.close();
