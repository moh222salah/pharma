const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-qa-owner', 'utf8').trim();
(async () => {
  const b = await chromium.launch();
  const one = async (name, locale, theme) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale });
    await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'localhost', path: '/' }]);
    const page = await ctx.newPage();
    await page.goto(`http://localhost:3100/${locale}/pos`, { waitUntil: 'networkidle' });
    await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); localStorage.setItem('pharma-theme', t); }, theme);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `/downloads/shots/${name}.png`, clip: { x: 0, y: 0, width: 390, height: 180 } });
    const info = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="pos-shift-line"]');
      const shop = document.querySelector('[data-testid="pos-shop-name"]');
      const r = el ? el.getBoundingClientRect() : null;
      const cs = el ? getComputedStyle(el) : null;
      return { text: el ? el.textContent.trim() : null, clipped: el ? el.scrollWidth > el.clientWidth + 1 : null, lines: r ? Math.round(r.height / parseFloat(cs.lineHeight)) : null, shopStillThere: !!shop };
    });
    console.log(name, JSON.stringify(info));
    await ctx.close();
  };
  await one('HDR3-ar-light', 'ar', 'light');
  await one('HDR3-ar-dark', 'ar', 'dark');
  await one('HDR3-en-light', 'en', 'light');
  await b.close();
})();
