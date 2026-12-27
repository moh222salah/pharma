const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-qa', 'utf8').trim();
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: 'ar' });
    await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'localhost', path: '/' }]);
    const page = await ctx.newPage();
    await page.goto('http://localhost:3100/ar/pos', { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    const m = await page.evaluate(() => {
      const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); if (cs.display === 'none' || b.width === 0) return null; return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), w: Math.round(b.width) }; };
      return { vh: window.innerHeight, dock: r('.dock'), cartBar: r('.pos-cart-bar'), mobileBar: r('[data-testid="pos-mobile-bar"]') };
    });
    console.log(w, JSON.stringify(m));
    await ctx.close();
  }
  await b.close();
})();
