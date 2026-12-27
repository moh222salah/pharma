const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-qa-owner', 'utf8').trim();
(async () => {
  const b = await chromium.launch();
  const one = async (name, locale, theme) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale });
    await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'localhost', path: '/' }]);
    const page = await ctx.newPage();
    const errs = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(`http://localhost:3100/${locale}/pos`, { waitUntil: 'networkidle' });
    await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); localStorage.setItem('pharma-theme', t); }, theme);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `/downloads/shots/${name}.png`, clip: { x: 0, y: 0, width: 390, height: 120 } });
    const disc = await page.evaluate(() => [...document.querySelectorAll('.app-header-x .phone-icon .phone-disc')].map((d) => {
      const cs = getComputedStyle(d);
      return { bg: cs.backgroundColor, color: cs.color };
    }));
    console.log(name, JSON.stringify(disc), errs.length ? errs[0] : 'no-errors');
    await ctx.close();
  };
  await one('HDR-ar-light', 'ar', 'light');
  await one('HDR-en-light', 'en', 'light');
  await one('HDR-ar-dark', 'ar', 'dark');
  await one('HDR-en-dark', 'en', 'dark');
  await b.close();
})();
