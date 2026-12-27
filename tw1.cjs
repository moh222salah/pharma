const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-qa-owner', 'utf8').trim();
(async () => {
  const browser = await chromium.launch();
  const shot = async (name, width, height, url, prep) => {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, locale: 'ar-EG' });
    await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'localhost', path: '/' }]);
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(url, { waitUntil: 'networkidle' });
    if (prep) await prep(page);
    await page.waitForTimeout(700);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await page.screenshot({ path: `/downloads/shots/${name}.png`, fullPage: false });
    console.log(name, 'overflowX', overflow, 'errors', JSON.stringify(errors.slice(0, 3)));
    await ctx.close();
  };
  const openConvo = async (page) => {
    await page.waitForSelector('[data-testid="tawasul-convo-direct"]', { timeout: 8000 });
    await page.click('[data-testid="tawasul-convo-direct"]');
    await page.waitForTimeout(600);
  };
  await shot('TW-1440-ar', 1440, 1000, 'http://localhost:3100/ar/tawasul', openConvo);
  await shot('TW-390-list', 390, 844, 'http://localhost:3100/ar/tawasul');
  await shot('TW-390-thread', 390, 844, 'http://localhost:3100/ar/tawasul', openConvo);
  await shot('TW-1440-en', 1440, 1000, 'http://localhost:3100/en/tawasul', openConvo);
  await browser.close();
})();
