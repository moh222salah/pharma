const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
(async()=>{
  const b=await chromium.launch(); const out={errs:[]};
  // 1440: pay window fills the shell
  let c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  let p=await c.newPage(); p.setDefaultTimeout(15000);
  p.on('pageerror',e=>out.errs.push(e.message.slice(0,120)));
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1600);
  await p.locator('[data-testid^="pos-product-"]').nth(0).evaluate(el=>el.click()); await p.waitForTimeout(300);
  await p.locator('[data-testid^="pos-product-"]').nth(1).evaluate(el=>el.click()); await p.waitForTimeout(400);
  await p.locator('[data-testid="pos-cart-bar"]').evaluate(el=>el.click()); await p.waitForTimeout(700);
  out.cartFooter=await p.evaluate(()=>{const t=document.querySelector('[data-testid="pos-total"]')?.parentElement?.parentElement?.innerText; return t?t.replace(/\n/g,' | ').slice(0,160):null;});
  await p.screenshot({path:'/downloads/shots/PG-cart-1440.png'});
  await p.locator('[data-testid="pos-pay-open"]').evaluate(el=>el.click()); await p.waitForTimeout(800);
  out.pay=await p.evaluate(()=>{
    const shell=document.querySelector('.cart-window:not(.is-inline)').getBoundingClientRect();
    const inner=document.querySelector('.pay-window').getBoundingClientRect();
    const body=document.querySelector('.pay-window');
    return {shell:[Math.round(shell.width),Math.round(shell.height)], inner:[Math.round(inner.width),Math.round(inner.height)],
            fillsInner: Math.round(inner.width)>=Math.round(shell.width)-2, scrollW: body.scrollWidth, clientW: body.clientWidth};
  });
  await p.screenshot({path:'/downloads/shots/PG-pay-1440.png'});
  await c.close();
  // 390: header icons measured precisely + drawer head + zero badge
  c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  p=await c.newPage(); p.setDefaultTimeout(15000);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
  out.icons=await p.evaluate(()=>{
    const hdr=document.querySelector('header.app-header-x');
    return [...hdr.querySelectorAll('.phone-icon')].map(e=>{const b=e.getBoundingClientRect(); return {id:e.getAttribute('data-testid')||e.className.slice(0,20), w:Math.round(b.width), h:Math.round(b.height), bg:getComputedStyle(e).backgroundColor};});
  });
  out.badgeEmpty=await p.evaluate(()=>{const t=document.querySelector('[data-testid="pos-float-cart"]'); return {has:!!t.querySelector('.dock-cart-count'), text:t.textContent.trim()};});
  await p.screenshot({path:'/downloads/shots/PG-pos-390.png'});
  await p.locator('[data-testid="header-menu"]').evaluate(el=>el.click()); await p.waitForTimeout(700);
  out.drawerHead=await p.evaluate(()=>{
    const head=document.querySelector('.drawer-panel > div');
    return {text:head.innerText.replace(/\n/g,' | '), svgs:head.querySelectorAll('svg').length};
  });
  await p.screenshot({path:'/downloads/shots/PG-drawer-390.png'});
  console.log(JSON.stringify(out,null,1)); await b.close();
})();
