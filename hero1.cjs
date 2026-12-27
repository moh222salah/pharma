const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-qa-owner', 'utf8').trim();
(async () => {
  const b = await chromium.launch();
  const one = async (name, w, h, locale, theme, dsf, clip) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, locale });
    await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'localhost', path: '/' }]);
    const page = await ctx.newPage();
    const errs = []; page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(`http://localhost:3100/${locale}/pos`, { waitUntil: 'networkidle' });
    await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); localStorage.setItem('pharma-theme', t); }, theme);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `/downloads/shots/${name}.png`, ...(clip ? { clip } : {}) });
    const chip = await page.evaluate(() => { const el = document.querySelector('[data-testid="pos-shift-chip"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { text: el.innerText.replace(/\n/g, ' | '), w: Math.round(r.width), h: Math.round(r.height) }; });
    console.log(name, JSON.stringify(chip), errs.length ? errs[0] : 'no-errors');
    await ctx.close();
  };
  await one('HERO-ar-390', 390, 844, 'ar', 'light', 2);
  await one('HERO-ar-390-night', 390, 844, 'ar', 'dark', 2);
  await one('HERO-en-390', 390, 844, 'en', 'light', 2);
  await one('HERO-1440', 1440, 1000, 'ar', 'light', 2);
  await one('HERO-crop1x', 390, 844, 'ar', 'light', 1, { x: 0, y: 100, width: 390, height: 190 });
  await b.close();
})();
