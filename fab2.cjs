const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-qa-owner', 'utf8').trim();
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 5, locale: 'ar' });
  await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'localhost', path: '/' }]);
  const page = await ctx.newPage();
  await page.goto('http://localhost:3100/ar/pos', { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await page.screenshot({ path: '/downloads/shots/FAB-zoom2.png', clip: { x: 6, y: 682, width: 80, height: 74 } });
  await page.screenshot({ path: '/downloads/shots/FAB-ar-light2.png' });
  await b.close();
})();
