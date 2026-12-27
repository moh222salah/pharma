const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-prod', 'utf8').trim();
const HOST = 'pharma-phi-three.vercel.app';
const OUT = '/downloads/shots';
const errors = [];
(async () => {
  const b = await chromium.launch();
  const open = async (w, h, locale, theme) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale });
    await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: HOST, path: '/' }]);
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${w}/${locale}/${theme}: ${m.text()}`); });
    page.on('pageerror', (e) => errors.push(`${w}/${locale}/${theme}: pageerror ${e.message}`));
    await page.goto(`https://${HOST}/${locale}/pos`, { waitUntil: 'networkidle' });
    await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); localStorage.setItem('pharma-theme', t); }, theme);
    await page.waitForTimeout(800);
    return { ctx, page };
  };
  for (const [w, h, clipY, clipH] of [[390, 844, 60, 230], [1440, 900, 80, 210]]) {
    for (const locale of ['ar', 'en']) {
      for (const theme of ['light', 'dark']) {
        const { ctx, page } = await open(w, h, locale, theme);
        const m = await page.evaluate(() => {
          const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); if (!b.width) return null;
            const cs = getComputedStyle(el); return { x: Math.round(b.x), right: Math.round(b.right), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), bg: cs.backgroundColor, border: cs.borderTopWidth, color: cs.color }; };
          return { dir: document.documentElement.dir, chip: r('[data-testid="pos-shift-chip"]'), cat: r('[data-testid="pos-category-select"]'), sort: r('[data-testid="pos-sort"]'),
                   fab: r('.tw-fab'), dock: r('.dock'), bar: r('.pos-cart-bar'), vw: window.innerWidth, vh: window.innerHeight,
                   overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
        });
        console.log(w, locale, theme, JSON.stringify(m));
        await page.screenshot({ path: `${OUT}/LIVE7-${w}-${locale}-${theme}.png` });
        await page.screenshot({ path: `${OUT}/LIVE7-${w}-${locale}-${theme}-top.png`, clip: { x: 0, y: clipY, width: w, height: clipH } });
        if (w === 1440) {
          await page.hover('[data-testid="pos-sort"]');
          await page.waitForTimeout(420);
          await page.screenshot({ path: `${OUT}/LIVE7-${w}-${locale}-${theme}-hover.png`, clip: { x: 0, y: clipY, width: w, height: clipH } });
          const box = await (await page.$('[data-testid="pos-sort"]')).boundingBox();
          await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
          await page.mouse.down();
          await page.waitForTimeout(150);
          await page.screenshot({ path: `${OUT}/LIVE7-${w}-${locale}-${theme}-press.png`, clip: { x: 0, y: clipY, width: w, height: clipH } });
          await page.mouse.up();
        }
        await ctx.close();
      }
    }
  }
  console.log('CONSOLE ERRORS', JSON.stringify(errors));
  await b.close();
})();
