const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-prod', 'utf8').trim();
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar' });
  await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'pharma-phi-three.vercel.app', path: '/' }]);
  const page = await ctx.newPage();
  await page.goto('https://pharma-phi-three.vercel.app/ar/pos', { waitUntil: 'networkidle' });
  await page.click('[data-testid^="pos-product-"]');
  await page.waitForTimeout(300);
  await page.click('.dock-cart-tile');
  await page.waitForTimeout(600);
  await page.click('text=تحصيل');
  await page.waitForTimeout(800);
  const sw = await page.$('[data-testid="pos-direct-sale"]');
  await page.screenshot({ path: '/downloads/shots/LIVE-direct-switch.png' });
  console.log('direct switch present:', !!sw);
  // close without selling
  await page.keyboard.press('Escape');
  await b.close();
})();
