const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-qa', 'utf8').trim();
const OUT = '/downloads/shots';
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    for (const locale of ['ar', 'en']) {
      for (const theme of ['light', 'dark']) {
        const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale });
        await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'localhost', path: '/' }]);
        const page = await ctx.newPage();
        await page.goto(`http://localhost:3100/${locale}/pos`, { waitUntil: 'networkidle' });
        await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); localStorage.setItem('pharma-theme', t); }, theme);
        await page.waitForTimeout(700);
        const m = await page.evaluate(() => {
          const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); if (!b.width) return null; return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), right: Math.round(b.right), bottom: Math.round(b.bottom) }; };
          return { dir: document.documentElement.dir, fab: r('.tw-fab'), dock: r('.dock'), bar: r('.pos-cart-bar'),
                   rail: r('aside, .side-rail, nav[aria-label]'), vw: window.innerWidth, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
        });
        console.log(w, locale, theme, JSON.stringify(m));
        await page.screenshot({ path: `${OUT}/FAB10-${w}-${locale}-${theme}.png` });
        await ctx.close();
      }
    }
  }
  await b.close();
})();
