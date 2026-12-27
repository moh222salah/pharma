const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{
  const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
  const b=await chromium.launch(); const out={};
  // phone: drawer open, settings last + account card, no icon row
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(9000);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1400);
  await p.locator('[data-testid="header-menu"]').evaluate(el=>el.click()); await p.waitForTimeout(800);
  out.drawer=await p.evaluate(()=>{
    const nav=[...document.querySelectorAll('.drawer-panel nav a')];
    const card=document.querySelector('.drawer-panel [data-testid="account-card-body"]');
    return {lastNav: nav.length?nav[nav.length-1].getAttribute('data-testid'):null, navCount:nav.length,
            card: card?card.textContent.trim():null,
            chevron: !!document.querySelector('[data-testid="drawer-chevron"]')};
  });
  await p.evaluate(()=>{const s=document.querySelector('.drawer-panel .scroll-y'); if(s) s.scrollTop=s.scrollHeight;});
  await p.waitForTimeout(400);
  await p.screenshot({path:'/downloads/shots/P6-drawer-390.png'});
  await c.close();
  // laptop: menu foot
  const c2=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,locale:'ar-EG'});
  await c2.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p2=await c2.newPage(); p2.setDefaultTimeout(9000);
  await p2.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p2.waitForTimeout(1400);
  out.laptop=await p2.evaluate(()=>{
    const nav=[...document.querySelectorAll('aside nav a')];
    const card=document.querySelector('aside [data-testid="account-card-body"]');
    return {lastNav: nav.length?nav[nav.length-1].getAttribute('data-testid'):null, navCount:nav.length,
            card: card?card.textContent.trim():null, hamburger: document.querySelectorAll('[data-testid="header-menu"]').length,
            signout: !!document.querySelector('[data-testid="header-signout"]')};
  });
  await p2.screenshot({path:'/downloads/shots/P6-laptop-1440.png'});
  console.log(JSON.stringify(out,null,1));
  await b.close();
})();
