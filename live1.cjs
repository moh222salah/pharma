const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-prod', 'utf8').trim();
(async () => {
  const b = await chromium.launch();
  const one = async (name, w, h, locale, theme, prep, clip) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale });
    await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'pharma-phi-three.vercel.app', path: '/' }]);
    const page = await ctx.newPage();
    const errs = []; page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(`https://pharma-phi-three.vercel.app/${locale}/pos`, { waitUntil: 'networkidle' });
    await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); localStorage.setItem('pharma-theme', t); }, theme);
    if (prep) await prep(page);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `/downloads/shots/${name}.png`, ...(clip ? { clip } : {}) });
    console.log(name, errs.length ? 'ERR ' + errs[0] : 'clean');
    await ctx.close();
  };
  await one('LIVE-ar-390', 390, 844, 'ar', 'light');
  await one('LIVE-ar-390-night', 390, 844, 'ar', 'dark');
  await one('LIVE-en-390', 390, 844, 'en', 'light');
  await one('LIVE-1440', 1440, 1000, 'ar', 'light');
  await one('LIVE-drawer', 390, 844, 'ar', 'light', async (p) => { await p.click('[data-testid="header-menu"]'); await p.waitForTimeout(500); });
  await one('LIVE-fab-crop', 390, 844, 'ar', 'light', null, { x: 0, y: 620, width: 130, height: 110 });
  await one('LIVE-direct', 390, 844, 'ar', 'light', async (p) => {
    await p.click('[data-testid="pos-product-PH-000020"]').catch(() => {});
    await p.waitForTimeout(600);
    const cart = await p.$('[data-testid="dock-cart"]');
    if (cart) { await cart.click(); await p.waitForTimeout(700); }
  });
  await b.close();
})();
