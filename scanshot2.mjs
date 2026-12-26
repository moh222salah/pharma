import { chromium } from 'playwright';
import fs from 'fs';
const tok = fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const B = 'http://localhost:3100';
const out = '/downloads/shots/';
const b = await chromium.launch();
async function ctx(w,h){
  const c = await b.newContext({viewport:{width:w,height:h}, deviceScaleFactor:2, locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  return c;
}
const report = {};

// hero at three widths
for (const [w,h] of [[390,844],[717,900],[1440,900]]) {
  const c = await ctx(w,h); const p = await c.newPage();
  await p.goto(B+'/ar/pos',{waitUntil:'networkidle'});
  await p.waitForTimeout(1400);
  const m = await p.evaluate(() => {
    const s = document.querySelector('.phx-search');
    const btn = document.querySelector('[data-testid="pos-scan-open"]');
    const inp = document.querySelector('[data-testid="pos-search"]');
    const sb = s?.getBoundingClientRect(), bb = btn?.getBoundingClientRect();
    return {
      field: sb && {x:Math.round(sb.x),y:Math.round(sb.y),w:Math.round(sb.width),h:Math.round(sb.height)},
      scan: bb && {x:Math.round(bb.x),y:Math.round(bb.y),w:Math.round(bb.width),h:Math.round(bb.height)},
      inside: !!(sb&&bb) && bb.left>=sb.left-1 && bb.right<=sb.right+1 && bb.top>=sb.top-1 && bb.bottom<=sb.bottom+1,
      inputClipped: inp ? inp.scrollWidth > inp.clientWidth+1 : null,
      inputW: inp?.clientWidth ?? null,
      docOverflow: document.documentElement.scrollWidth > window.innerWidth,
      tiles: document.querySelectorAll('.phx-scan').length,
    };
  });
  report['hero'+w] = m;
  await p.screenshot({path: out+`SCAN2-hero-${w}.png`, clip:{x:0,y:0,width:w,height:Math.min(h,520)}});
  // the scan tile opens the camera sheet
  if (w===390) {
    await p.click('[data-testid="pos-scan-open"]');
    await p.waitForTimeout(900);
    report.sheet = await p.evaluate(() => ({ sheet: !!document.querySelector('[data-testid="scan-sheet"]'), text: document.body.innerText.slice(0,0) }));
    await p.screenshot({path: out+'SCAN2-camera-390.png'});
    await p.keyboard.press('Escape');
  }
  await c.close();
}

// products screen: known barcode -> that item; unknown -> new-item form prefilled
{
  const c = await ctx(1440,900); const p = await c.newPage();
  await p.goto(B+'/ar/products',{waitUntil:'networkidle'});
  await p.waitForTimeout(1200);
  await p.click('h1');
  await p.keyboard.type('6221031001234',{delay:14});
  await p.keyboard.press('Enter');
  await p.waitForTimeout(1100);
  report.known = await p.evaluate(() => ({
    note: document.querySelector('[data-testid="products-scan-note"]')?.textContent ?? null,
    scannedCard: document.querySelector('.cat-card.is-scanned')?.getAttribute('data-testid') ?? null,
    editorOpen: !!document.querySelector('[data-testid="catalogue-card-PH-000548"] [data-testid^="catalogue-name-"]'),
    cards: document.querySelectorAll('[data-row]').length,
  }));
  await p.screenshot({path: out+'SCAN2-known-1440.png'});
  await c.close();
}
{
  const c = await ctx(1440,900); const p = await c.newPage();
  await p.goto(B+'/ar/products',{waitUntil:'networkidle'});
  await p.waitForTimeout(1200);
  await p.click('h1');
  await p.keyboard.type('9990001112223',{delay:14});
  await p.keyboard.press('Enter');
  await p.waitForTimeout(900);
  report.unknown = await p.evaluate(() => {
    const dlg = document.querySelector('[role="dialog"]') || document.querySelector('.modal, .sheet');
    const inputs = [...document.querySelectorAll('input')].map(i=>({name:i.name||i.getAttribute('data-testid')||i.placeholder, value:i.value}));
    return { dialog: !!dlg, note: document.querySelector('[data-testid="products-scan-note"]')?.textContent ?? null,
             barcodeField: inputs.filter(i=>/barcode|باركود|الكود/i.test(String(i.name))).slice(0,3),
             text: dlg ? dlg.innerText.slice(0,120) : null };
  });
  await p.screenshot({path: out+'SCAN2-unknown-1440.png'});
  await c.close();
}
console.log(JSON.stringify(report,null,1));
await b.close();
