const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-prod', 'utf8').trim();
const HOST = 'pharma-phi-three.vercel.app';
const OUT = '/downloads/shots';
const errors = [];

(async () => {
  const b = await chromium.launch();
  const shot = async (name, w, h, locale, theme, prep) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale });
    await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: HOST, path: '/' }]);
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
    page.on('pageerror', (e) => errors.push(`${name}: pageerror ${e.message}`));
    await page.goto(`https://${HOST}/${locale}/pos`, { waitUntil: 'networkidle' });
    await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); localStorage.setItem('pharma-theme', t); }, theme);
    await page.waitForTimeout(500);
    if (prep) await prep(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await page.screenshot({ path: `${OUT}/${name}.png` });
    console.log(`${name}: overflow ${overflow}px, errors ${errors.length}`);
    await ctx.close();
  };

  const cart = async (page) => {
    await page.click('[data-testid^="pos-product-"]');
    await page.waitForTimeout(400);
    const tile = await page.$('.dock-cart-tile');
    if (tile) await tile.click(); else await page.click('text=السلة');
    await page.waitForTimeout(900);
  };

  const pay = async (page) => {
    await cart(page);
    await page.click('text=تحصيل');
    await page.waitForTimeout(900);
    const sw = await page.$('[data-testid="pos-direct-sale"]');
    if (sw) await sw.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
  };

  await shot('LIVE-ar-390', 390, 844, 'ar', 'light');
  await shot('LIVE-ar-390-night', 390, 844, 'ar', 'dark');
  await shot('LIVE-en-390', 390, 844, 'en', 'light');
  await shot('LIVE-1440', 1440, 900, 'ar', 'light');
  await shot('LIVE-drawer', 390, 844, 'ar', 'light', async (page) => {
    await page.click('[data-testid="pos-drawer-toggle"], .pos-rail-btn[data-testid*="menu"], button[aria-label*="قائمة"]').catch(() => {});
    await page.waitForTimeout(900);
  });
  await shot('LIVE-direct-switch', 390, 844, 'ar', 'light', pay);

  // The floating handset, cropped at 1x so it can be judged on its own.
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ar' });
  await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: HOST, path: '/' }]);
  const page = await ctx.newPage();
  await page.goto(`https://${HOST}/ar/pos`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  const fab = await page.$('.tw-fab');
  if (fab) await fab.screenshot({ path: `${OUT}/LIVE-fab-crop.png` });
  console.log('fab found:', !!fab);
  await ctx.close();

  console.log('CONSOLE ERRORS', JSON.stringify(errors));
  await b.close();
})();
