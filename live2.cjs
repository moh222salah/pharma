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
  await page.waitForTimeout(400);
  const tile = await page.$('.dock-cart-tile');
  if (tile) await tile.click(); else await page.click('text=السلة');
  await page.waitForTimeout(900);
  const has = await page.$('[data-testid="pos-direct-sale"]');
  await page.screenshot({ path: '/downloads/shots/LIVE-direct-window.png' });
  console.log('direct switch present:', !!has);
  await b.close();
})();
