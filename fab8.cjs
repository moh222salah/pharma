const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-qa', 'utf8').trim();
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: 'ar' });
  await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'localhost', path: '/' }]);
  const page = await ctx.newPage();
  await page.goto('http://localhost:3100/ar/pos', { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  const m = await page.evaluate(() => { const r = document.querySelector('.tw-fab').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  await page.screenshot({ path: '/downloads/shots/FAB7-detail3x.png', clip: { x: m.x - 8, y: m.y - 8, width: m.w + 16, height: m.h + 16 } });
  // night
  await page.evaluate(() => { document.documentElement.setAttribute('data-theme', 'dark'); localStorage.setItem('pharma-theme', 'dark'); });
  await page.waitForTimeout(400);
  await page.screenshot({ path: '/downloads/shots/FAB7-detail3x-dark.png', clip: { x: m.x - 8, y: m.y - 8, width: m.w + 16, height: m.h + 16 } });
  console.log(JSON.stringify(m));
  await b.close();
})();
