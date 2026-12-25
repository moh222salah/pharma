import { chromium } from 'playwright';
const pass = (await import('fs')).readFileSync('/tmp/p0-owner-pass','utf8').trim();
const b = await chromium.launch();
const out = {};
for (const [w,h,tag] of [[1440,900,'1440'],[393,844,'393']]) {
  const ctx = await b.newContext({ viewport:{width:w,height:h}, deviceScaleFactor:2 });
  await ctx.addInitScript(t=>localStorage.setItem("pharma-theme",t),"light");
  const p = await ctx.newPage();
  await p.goto('https://pharma-phi-three.vercel.app/ar/login',{waitUntil:'networkidle'});
  await p.getByLabel('البريد الإلكتروني').fill('p0.owner@pharma.local');
  await p.getByLabel('كلمة المرور').fill(pass);
  await p.getByRole('button',{name:'تسجيل الدخول'}).click();
  await p.waitForTimeout(3500);
  await p.goto('https://pharma-phi-three.vercel.app/ar/pos',{waitUntil:'networkidle'});
  await p.waitForTimeout(4000);
  const r = await p.evaluate(()=>{
    const txt=[...document.querySelectorAll('*')].filter(e=>e.children.length===0).map(e=>e.textContent.trim());
    const zero = txt.filter(t=>/^0\.00$/.test(t)).length;
    const prices = txt.filter(t=>/^\d{1,3}(,\d{3})*\.\d{2}$/.test(t)).slice(0,6);
    return {zero, prices, tiles: document.querySelectorAll('[data-testid="pos-tile"],button').length, hscroll: document.documentElement.scrollWidth>window.innerWidth};
  });
  out[tag]=r;
  await p.screenshot({path:`/downloads/shots/LIVE-pos-${tag}.png`});
  await p.goto('https://pharma-phi-three.vercel.app/ar/sales',{waitUntil:'networkidle'});
  await p.waitForTimeout(2500);
  const s = await p.evaluate(()=>{
    const body=document.body.innerText;
    const chips=[...document.querySelectorAll('button,a')].map(e=>e.textContent.trim()).filter(t=>t&&t.length<12).slice(0,10);
    return {hasHomeAsBody: (document.querySelector('main')?.innerText||'').includes('الرئيسية'), chips, hscroll: document.documentElement.scrollWidth>window.innerWidth};
  });
  out['sales'+tag]=s;
  await p.screenshot({path:`/downloads/shots/LIVE-sales-${tag}.png`});
  await ctx.close();
}
console.log(JSON.stringify(out,null,1));
await b.close();
