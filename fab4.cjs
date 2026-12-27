const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-qa-owner', 'utf8').trim();
(async () => {
  const b = await chromium.launch();
  const probe = async (w, h, dsf, name, clip) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, locale: 'ar' });
    await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'localhost', path: '/' }]);
    const page = await ctx.newPage();
    await page.goto('http://localhost:3100/ar/pos', { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    const under = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="dock-tawasul"]');
      const r = el.getBoundingClientRect();
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const stack = document.elementsFromPoint(cx, cy).filter((n) => !el.contains(n));
      const top = stack[0];
      const cartBtn = stack.find((n) => n.closest('[data-testid^="pos-product-"]') || n.tagName === 'BUTTON');
      return { top: top ? (top.className || top.tagName).toString().slice(0, 60) : null, controlUnder: !!cartBtn && cartBtn.tagName === 'BUTTON' };
    });
    await page.screenshot({ path: `/downloads/shots/${name}.png`, ...(clip ? { clip } : {}) });
    console.log(name, JSON.stringify(under));
    await ctx.close();
  };
  await probe(390, 844, 1, 'FAB3-crop1x', { x: 0, y: 640, width: 130, height: 120 });
  await probe(390, 844, 2, 'FAB3-ar-light');
  await probe(1440, 1000, 2, 'FAB3-1440');
  await b.close();
})();
