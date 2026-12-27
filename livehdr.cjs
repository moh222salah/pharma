const { chromium } = require('playwright');
(async()=>{
  const b=await chromium.launch();
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
  const p=await c.newPage();
  await p.goto('https://pharma-phi-three.vercel.app/ar/login',{waitUntil:'networkidle',timeout:45000});
  await p.waitForTimeout(1200);
  const hdr=await p.evaluate(()=>[...document.querySelectorAll('header')].map(h=>({cls:h.className.slice(0,60),h:Math.round(h.getBoundingClientRect().height),kids:[...h.querySelectorAll('button,a,[data-testid],input')].map(e=>({t:e.getAttribute('data-testid'),aria:e.getAttribute('aria-label'),cls:(e.className||'').toString().slice(0,50)}))})));
  console.log(JSON.stringify(hdr,null,1));
  await b.close();
})();
