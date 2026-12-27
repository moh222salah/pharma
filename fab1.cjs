const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-qa-owner', 'utf8').trim();
(async () => {
  const b = await chromium.launch();
  const one = async (name, w, h, locale, theme, prep, clip) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, locale });
    await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'localhost', path: '/' }]);
    const page = await ctx.newPage();
    await page.goto(`http://localhost:3100/${locale}/pos`, { waitUntil: 'networkidle' });
    await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); localStorage.setItem('pharma-theme', t); }, theme);
    if (prep) await prep(page);
    await page.waitForTimeout(500);
    const box = await page.evaluate(() => { const el = document.querySelector('[data-testid="dock-tawasul"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, vis: getComputedStyle(el).opacity }; });
    await page.screenshot({ path: `/downloads/shots/${name}.png`, ...(clip ? { clip } : {}) });
    console.log(name, JSON.stringify(box));
    await ctx.close();
  };
  await one('FAB-ar-light', 390, 844, 'ar', 'light');
  await one('FAB-ar-night', 390, 844, 'ar', 'dark');
  await one('FAB-en-light', 390, 844, 'en', 'light');
  await one('FAB-1440', 1440, 1000, 'ar', 'light');
  await one('FAB-drawer-open', 390, 844, 'ar', 'light', async (page) => {
    await page.click('[data-testid="header-menu"]');
    await page.waitForTimeout(500);
  });
  await one('FAB-zoom', 390, 844, 'ar', 'light', null, { x: 8, y: 600, width: 110, height: 110 });
  await b.close();
})();
