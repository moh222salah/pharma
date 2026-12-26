import { chromium } from 'playwright';
import fs from 'fs';
const tok = fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const B = 'http://localhost:3100', out = '/downloads/shots/';
const b = await chromium.launch(); const r = {};
for (const [w,h] of [[390,844],[1440,900]]) {
  const c = await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p = await c.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0,120)));
  await p.goto(B+'/ar/pos', {waitUntil:'networkidle'}); await p.waitForTimeout(1500);
  const openCart = async () => {
    const phone = await p.$('[data-testid="pos-float-cart"]');
    const desk = await p.$('[data-testid="pos-cart-toggle"]');
    const visible = async (el) => el && (await el.boundingBox()) ? true : false;
    if (w < 1024 && await visible(phone)) await p.click('[data-testid="pos-float-cart"]', {force:true});
    else await p.click('[data-testid="pos-cart-toggle"]', {force:true});
    await p.waitForTimeout(800);
  };

  await openCart();
  r['empty'+w] = await p.evaluate(() => {
    const s = document.querySelector('.cart-sheet'); if (!s) return {missing:true};
    const bb = s.getBoundingClientRect();
    const back = document.querySelector('[data-testid="pos-cart-backdrop"]');
    const cs = back ? getComputedStyle(back) : null;
    return {box:{x:Math.round(bb.x),y:Math.round(bb.y),w:Math.round(bb.width),h:Math.round(bb.height)},
      areaPct: Math.round((bb.width*bb.height)/(innerWidth*innerHeight)*1000)/10,
      backdropBg: cs?.backgroundColor, blur: cs?.backdropFilter,
      tillAbove: Math.round(bb.top), overflow: document.documentElement.scrollWidth-innerWidth};
  });
  await p.screenshot({path: out+`WIN-empty-${w}.png`});

  await p.click('[data-testid="pos-cart-close"]', {force:true}); await p.waitForTimeout(400);
  const cards = await p.$$eval('[data-testid^="pos-product-"]', els => els.slice(0,11).map(e => e.getAttribute('data-testid')));
  for (const t of cards) { await p.click(`[data-testid="${t}"]`, {force:true}); await p.waitForTimeout(150); }
  await openCart();
  r['filled'+w] = await p.evaluate(() => {
    const s = document.querySelector('.cart-sheet'); const bb = s.getBoundingClientRect();
    const tot = document.querySelector('[data-testid="pos-total"]').getBoundingClientRect();
    const pay = document.querySelector('[data-testid="pos-pay-open"]').getBoundingClientRect();
    const sc = document.querySelector('.cart-sheet .scroll-y');
    return {qty: document.querySelector('[data-testid="pos-float-count"]')?.textContent,
      areaPct: Math.round((bb.width*bb.height)/(innerWidth*innerHeight)*1000)/10,
      totalInWindow: tot.top>=bb.top-1 && tot.bottom<=bb.bottom+1,
      payInWindow: pay.top>=bb.top-1 && pay.bottom<=bb.bottom+1,
      inner: sc ? {sh:sc.scrollHeight, ch:sc.clientHeight, scrolls: sc.scrollHeight>sc.clientHeight+1} : null,
      overflow: document.documentElement.scrollWidth-innerWidth};
  });
  await p.screenshot({path: out+`WIN-filled-${w}.png`});

  await p.click('[data-testid="pos-pay-open"]', {force:true}); await p.waitForTimeout(800);
  r['pay'+w] = await p.evaluate(() => {
    const win = document.querySelector('.pay-window'); const bb = win.getBoundingClientRect();
    const done = document.querySelector('[data-testid="pos-complete"]').getBoundingClientRect();
    const wrap = document.querySelector('[data-testid="pos-pay-sheet"]');
    const body = win.querySelector('.scroll-y');
    return {box:{x:Math.round(bb.x),y:Math.round(bb.y),w:Math.round(bb.width),h:Math.round(bb.height)},
      areaPct: Math.round((bb.width*bb.height)/(innerWidth*innerHeight)*1000)/10,
      overlayBg: getComputedStyle(wrap).backgroundColor,
      completeInWindow: done.top>=bb.top-1 && done.bottom<=bb.bottom+1,
      tillAbove: Math.round(bb.top), innerScrolls: body? body.scrollHeight>body.clientHeight+1 : null,
      overflow: document.documentElement.scrollWidth-innerWidth};
  });
  await p.screenshot({path: out+`WIN-pay-${w}.png`});
  r['errs'+w] = errs.slice(0,3);
  await c.close();
}
console.log(JSON.stringify(r,null,1)); await b.close();
