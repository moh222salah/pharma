const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{
  const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
  const b=await chromium.launch(); const out={};
  for (const [w,h,tag] of [[390,844,'390'],[1440,900,'1440']]) {
    const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,locale:'ar-EG'});
    await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
    const p=await c.newPage(); p.setDefaultTimeout(9000); const errs=[];
    p.on('pageerror',e=>errs.push(e.message));
    await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1800);
    for (let i=0;i<2;i++){ const add=p.locator('[data-testid^="pos-product-"]').nth(i); if(await add.count()) await add.evaluate(el=>el.click()); await p.waitForTimeout(400); }
    await p.waitForTimeout(600);
    out[tag]=await p.evaluate(()=>{
      const g=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return {t:e.textContent.trim(),w:Math.round(b.width),x:Math.round(b.x),y:Math.round(b.y),vis:getComputedStyle(e).display};};
      const pill=document.querySelector('.cart-pill'); const pr=pill?pill.getBoundingClientRect():null;
      const cards=[...document.querySelectorAll('[data-testid^="pos-product-"]')].map(e=>{const r=e.getBoundingClientRect();return {sku:e.getAttribute('data-testid'),x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)};});
      const covered=pr?cards.filter(c=>!(c.x+c.w<pr.x||c.x>pr.x+pr.width||c.y+c.h<pr.y||c.y>pr.y+pr.height)).map(c=>c.sku):[];
      const hdr=document.querySelector('header.app-header-x:not(.hidden)')||document.querySelector('header');
      return {shop:g('[data-testid="pos-shop-name"]'), branch:g('.phx-status'), shift:g('.phx-shiftline'),
              headerName:g('[data-testid="header-shop-name"]'), phoneName:g('[data-testid="header-shop-name-phone"]'),
              headerH: hdr?Math.round(hdr.getBoundingClientRect().height):null,
              pill: pr?{x:Math.round(pr.x),y:Math.round(pr.y),w:Math.round(pr.width),h:Math.round(pr.height),bg:getComputedStyle(pill).backgroundColor}:null,
              covered, searchH: (()=>{const i=document.querySelector('[data-testid="pos-search"]');return i?Math.round(i.getBoundingClientRect().width):null;})()};
    });
    await p.screenshot({path:`/downloads/shots/P3-pos-${tag}.png`});
    out['errs'+tag]=errs.slice(0,2);
    await c.close();
  }
  console.log(JSON.stringify(out,null,1));
  await b.close();
})();
