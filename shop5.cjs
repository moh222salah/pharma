const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{
  const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
  const b=await chromium.launch(); const out={};
  for (const [w,h,tag] of [[390,844,'390'],[1440,900,'1440']]) {
    const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,locale:'ar-EG'});
    await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
    const p=await c.newPage(); p.setDefaultTimeout(9000); const errs=[];
    p.on('pageerror',e=>errs.push(e.message));
    await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1600);
    out[tag]=await p.evaluate(()=>{
      const g=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return {t:e.textContent.trim().slice(0,20),w:Math.round(b.width),h:Math.round(b.height),x:Math.round(b.x),y:Math.round(b.y)};};
      const hdr=[...document.querySelectorAll('header')].find(h=>h.getBoundingClientRect().height>0);
      return {bar: hdr?Math.round(hdr.getBoundingClientRect().height):null,
              mark:g('.phone-mark'), menuBtn:g('[data-testid="header-menu"]'), signout:g('[data-testid="header-signout"]'),
              search:g('[data-testid="global-search-mobile-input"]')||g('[data-testid="global-search"]'),
              settingsLast: (()=>{const links=[...document.querySelectorAll('nav a')];return links.length?links[links.length-1].getAttribute('data-testid'):null;})(),
              accountCard: g('[data-testid="account-card-body"]'),
              footIcons: [...document.querySelectorAll('.side-foot a, .side-foot button')].length,
              chevron: g('[data-testid="rail-toggle"]')};
    });
    await p.screenshot({path:`/downloads/shots/P4-pos-${tag}.png`});
    if (w===390) {
      await p.locator('[data-testid="header-menu"]').evaluate(el=>el.click()); await p.waitForTimeout(900);
      await p.screenshot({path:'/downloads/shots/P4-menu-open-390.png'});
      out['menuOpen390']=await p.evaluate(()=>({chevron:!!document.querySelector('[data-testid="drawer-chevron"]'),settingsLast:(()=>{const l=[...document.querySelectorAll('.drawer-panel nav a')];return l.length?l[l.length-1].getAttribute('data-testid'):null;})()}));
      await p.locator('[data-testid="drawer-chevron"]').evaluate(el=>el.click()); await p.waitForTimeout(700);
      await p.screenshot({path:'/downloads/shots/P4-menu-closed-390.png'});
    }
    out['errs'+tag]=errs.slice(0,2);
    await c.close();
  }
  console.log(JSON.stringify(out,null,1)); await b.close();
})();
