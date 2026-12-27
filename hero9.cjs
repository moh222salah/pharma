const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-qa', 'utf8').trim();
const OUT = '/downloads/shots';
const errors = [];
(async () => {
  const b = await chromium.launch();
  const open = async (w, h, locale, theme) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale });
    await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'localhost', path: '/' }]);
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${w}/${locale}: ${m.text()}`); });
    page.on('pageerror', (e) => errors.push(`${w}/${locale}: pageerror ${e.message}`));
    await page.goto(`http://localhost:3100/${locale}/pos`, { waitUntil: 'networkidle' });
    await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); localStorage.setItem('pharma-theme', t); }, theme);
    await page.waitForTimeout(700);
    return { ctx, page };
  };
  const probe = async (page) => page.evaluate(() => {
    const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); if (!b.width) return null;
      const cs = getComputedStyle(el); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height),
        bg: cs.backgroundColor, border: cs.borderTopWidth, color: cs.color, top: Math.round(b.top), bottom: Math.round(b.bottom) }; };
    const row = document.querySelector('.phx-top');
    const decor = Array.from(document.querySelectorAll('.phx-m')).map((el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return cs.display === 'none' ? null : { cls: el.className.split(' ').pop(), x: Math.round(b.x), w: Math.round(b.width) }; }).filter(Boolean);
    return { chip: r('[data-testid="pos-shift-chip"]'), all: r('[data-testid="pos-category-select"]'), sort: r('[data-testid="pos-sort"]'),
             rowH: row ? Math.round(row.getBoundingClientRect().height) : null, decor,
             overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  for (const [w, h, name, clipH] of [[390, 844, '390', 230], [1440, 900, '1440', 210]]) {
    for (const theme of ['light', 'dark']) {
      const { ctx, page } = await open(w, h, 'ar', theme);
      const m = await probe(page);
      console.log(name, theme, JSON.stringify(m));
      await page.screenshot({ path: `${OUT}/HERO9-${name}-${theme}.png` });
      await page.screenshot({ path: `${OUT}/HERO9-${name}-${theme}-top.png`, clip: { x: 0, y: w === 390 ? 60 : 80, width: w, height: clipH } });
      // hover the sort control, then the chip
      await page.hover('[data-testid="pos-sort"]');
      await page.waitForTimeout(420);
      await page.screenshot({ path: `${OUT}/HERO9-${name}-${theme}-hover.png`, clip: { x: 0, y: w === 390 ? 60 : 80, width: w, height: clipH } });
      await page.hover('[data-testid="pos-shift-chip"]');
      await page.waitForTimeout(420);
      await page.screenshot({ path: `${OUT}/HERO9-${name}-${theme}-hoverchip.png`, clip: { x: 0, y: w === 390 ? 60 : 80, width: w, height: clipH } });
      // press state
      const box = await page.$('[data-testid="pos-sort"]');
      const bb = await box.boundingBox();
      await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(160);
      await page.screenshot({ path: `${OUT}/HERO9-${name}-${theme}-press.png`, clip: { x: 0, y: w === 390 ? 60 : 80, width: w, height: clipH } });
      await page.mouse.up();
      await ctx.close();
    }
    // english light
    const { ctx, page } = await open(w, h, 'en', 'light');
    await page.screenshot({ path: `${OUT}/HERO9-${name}-en-top.png`, clip: { x: 0, y: w === 390 ? 60 : 80, width: w, height: clipH } });
    await ctx.close();
  }
  console.log('CONSOLE ERRORS', JSON.stringify(errors));
  await b.close();
})();
