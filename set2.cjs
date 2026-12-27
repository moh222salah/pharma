const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{
  const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
  const b=await chromium.launch(); const out={};
  const c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(12000); const errs=[];
  p.on('pageerror',e=>errs.push(e.message));
  await p.goto('http://localhost:3100/ar/settings',{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
  out.hasSections={identity:await p.locator('[data-testid="settings-identity"]').count(), theme:await p.locator('[data-testid="settings-theme"]').count()};
  await p.locator('[data-testid="settings-identity"]').scrollIntoViewIfNeeded();
  await p.screenshot({path:'/downloads/shots/SET1-before-1440.png'});
  // change the colour to teal and save
  await p.locator('[data-testid="settings-accent-0f7d75"]').click();
  await p.locator('[data-testid="settings-save-theme"]').click();
  await p.waitForTimeout(2500);
  out.accentToken=await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
  out.note=await p.evaluate(()=>document.querySelector('[data-testid="settings-identity-note"]')?.textContent??null);
  await p.screenshot({path:'/downloads/shots/SET2-colour-1440.png'});
  // change the name and save
  await p.fill('[data-testid="settings-name-ar"]','صيدلية النور');
  await p.fill('[data-testid="settings-name-en"]','Al Nour');
  await p.locator('[data-testid="settings-save-identity"]').click();
  await p.waitForTimeout(2500);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1600);
  out.band=await p.evaluate(()=>document.querySelector('[data-testid="pos-shop-name"]')?.textContent??null);
  out.headerPhone=await p.evaluate(()=>document.querySelector('[data-testid="header-shop-name-phone"]')?.textContent??null);
  await p.screenshot({path:'/downloads/shots/SET3-pos-1440.png'});
  out.errs=errs.slice(0,3);
  console.log(JSON.stringify(out,null,1));
  await b.close();
})();
