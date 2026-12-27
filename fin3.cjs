const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
(async()=>{
  const b=await chromium.launch(); const out={errs:[]};
  // 1440: cart row must not pass under the menu, open or closed
  let c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  let p=await c.newPage(); p.setDefaultTimeout(15000);
  p.on('pageerror',e=>out.errs.push(e.message.slice(0,120)));
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1800);
  out.row1440=await p.evaluate(()=>{
    const bar=document.querySelector('[data-testid="pos-cart-bar"]').getBoundingClientRect();
    const rail=document.querySelector('aside.side').getBoundingClientRect();
    return {barRight:Math.round(bar.right), railLeft:Math.round(rail.left), clear: bar.right<=rail.left+1, h:Math.round(bar.height), bottom:Math.round(bar.bottom), vh:innerHeight};
  });
  await p.screenshot({path:'/downloads/shots/PF-pos-1440.png'});
  // open the side menu wider (rail toggle) and re-check
  await p.locator('[data-testid="rail-toggle"]').evaluate(el=>el.click()); await p.waitForTimeout(700);
  out.row1440rail=await p.evaluate(()=>{
    const bar=document.querySelector('[data-testid="pos-cart-bar"]').getBoundingClientRect();
    const rail=document.querySelector('aside.side').getBoundingClientRect();
    return {barRight:Math.round(bar.right), railLeft:Math.round(rail.left), clear: bar.right<=rail.left+1};
  });
  await p.locator('[data-testid="rail-toggle"]').evaluate(el=>el.click()); await p.waitForTimeout(500);
  // one window: cart, pay and receipt share the box
  await p.locator('[data-testid^="pos-product-"]').nth(0).evaluate(el=>el.click()); await p.waitForTimeout(400);
  await p.locator('[data-testid="pos-cart-bar"]').evaluate(el=>el.click()); await p.waitForTimeout(700);
  const box=async()=>p.evaluate(()=>{const w=document.querySelector('.cart-window:not(.is-inline)'); if(!w) return null; const b=w.getBoundingClientRect(); return {w:Math.round(b.width),h:Math.round(b.height),cx:Math.round(b.x+b.width/2),cy:Math.round(b.y+b.height/2)};});
  out.cart=await box();
  await p.screenshot({path:'/downloads/shots/PF-cart-1440.png'});
  await p.locator('[data-testid="pos-pay-open"]').evaluate(el=>el.click()); await p.waitForTimeout(800);
  out.pay=await box();
  await p.screenshot({path:'/downloads/shots/PF-pay-1440.png'});
  const paid=await p.$('[data-testid="pos-paid"]'); if(paid) await paid.fill('1000');
  await p.locator('[data-testid="pos-complete"]').evaluate(el=>el.click()); await p.waitForTimeout(2500);
  out.receipt=await p.evaluate(()=>{const w=document.querySelector('[data-testid="receipt-card"]'); const b=w.getBoundingClientRect(); return {w:Math.round(b.width),h:Math.round(b.height),cls:w.className.slice(0,40)};});
  await p.screenshot({path:'/downloads/shots/PF-receipt-1440.png'});
  await c.close();
  // 390: header row, drawer actions, cart tile
  c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  p=await c.newPage(); p.setDefaultTimeout(15000);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
  out.header390=await p.evaluate(()=>{
    const ids=['header-shop-name-phone','header-search-toggle','header-language','header-menu'];
    return ids.map(id=>{const e=document.querySelector(`[data-testid="${id}"]`); if(!e) return {id,missing:true}; const b=e.getBoundingClientRect(); return {id,x:Math.round(b.x),w:Math.round(b.width),h:Math.round(b.height)};});
  });
  await p.screenshot({path:'/downloads/shots/PF-pos-390.png'});
  await p.locator('[data-testid="header-search-toggle"]').evaluate(el=>el.click()); await p.waitForTimeout(600);
  out.searchRow=!!(await p.$('[data-testid="phone-search-row"]'));
  await p.screenshot({path:'/downloads/shots/PF-search-390.png'});
  await p.locator('[data-testid="header-search-toggle"]').evaluate(el=>el.click()); await p.waitForTimeout(400);
  await p.locator('[data-testid="header-menu"]').evaluate(el=>el.click()); await p.waitForTimeout(700);
  out.drawerActions=await p.evaluate(()=>{const a=document.querySelector('[data-testid="drawer-actions"]'); const c=document.querySelector('[data-testid="account-card"]'); if(!a) return null; const ab=a.getBoundingClientRect(); const cb=c.getBoundingClientRect(); return {y:Math.round(ab.y), h:Math.round(ab.height), cardY:Math.round(cb.y), above: ab.bottom<=cb.top+2, buttons:a.querySelectorAll('button,a').length};});
  await p.screenshot({path:'/downloads/shots/PF-drawer-390.png'});
  console.log(JSON.stringify(out,null,1)); await b.close();
})();
