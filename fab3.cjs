const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-qa-owner', 'utf8').trim();
(async () => {
  const b = await chromium.launch();
  const shot = async (name, w, h, locale, theme, dsf, clip) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, locale });
    await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'localhost', path: '/' }]);
    const page = await ctx.newPage();
    await page.goto(`http://localhost:3100/${locale}/pos`, { waitUntil: 'networkidle' });
    await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); localStorage.setItem('pharma-theme', t); }, theme);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `/downloads/shots/${name}.png`, ...(clip ? { clip } : {}) });
    const box = await page.evaluate(() => { const el = document.querySelector('[data-testid="dock-tawasul"]'); const svg = el && el.querySelector('svg'); const r = el.getBoundingClientRect(); const s = svg.getBoundingClientRect(); return { tile: [Math.round(r.width), Math.round(r.height)], device: [Math.round(s.width), Math.round(s.height)], fillH: +(s.height / r.height).toFixed(2) }; });
    console.log(name, JSON.stringify(box));
    await ctx.close();
  };
  await shot('FAB2-zoom5x', 390, 844, 'ar', 'light', 5, { x: 6, y: 682, width: 80, height: 74 });
  await shot('FAB2-crop1x', 390, 844, 'ar', 'light', 1, { x: 0, y: 676, width: 120, height: 86 });
  await shot('FAB2-ar-light', 390, 844, 'ar', 'light', 2);
  await shot('FAB2-ar-night', 390, 844, 'ar', 'dark', 2);
  await shot('FAB2-1440', 1440, 1000, 'ar', 'light', 2);
  await b.close();
})();
