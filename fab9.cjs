const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-qa', 'utf8').trim();
const OUT = '/downloads/shots';
(async () => {
  const b = await chromium.launch();
  const shot = async (name, w, h, theme) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: 'ar' });
    await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'localhost', path: '/' }]);
    const page = await ctx.newPage();
    await page.goto('http://localhost:3100/ar/pos', { waitUntil: 'networkidle' });
    await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); localStorage.setItem('pharma-theme', t); }, theme);
    await page.waitForTimeout(700);
    const m = await page.evaluate(() => {
      const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), w: Math.round(b.width), x: Math.round(b.x) }; };
      const fab = r('.tw-fab'), dock = r('.dock'), bar = r('.pos-cart-bar');
      return { fab, dock, bar, vh: window.innerHeight, gapToDock: dock && fab ? dock.top - fab.bottom : (bar && fab ? bar.top - fab.bottom : null),
               overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    console.log(name, JSON.stringify(m));
    await page.screenshot({ path: `${OUT}/${name}.png` });
    const bottom = Math.max(0, h - 260);
    await page.screenshot({ path: `${OUT}/${name}-bottom.png`, clip: { x: 0, y: bottom, width: w, height: 260 } });
    await ctx.close();
  };
  await shot('FAB9-390-light', 390, 844, 'light');
  await shot('FAB9-390-dark', 390, 844, 'dark');
  await shot('FAB9-1440', 1440, 900, 'light');
  await b.close();
})();
