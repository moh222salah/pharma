const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-prod', 'utf8').trim();
const HOST = 'pharma-phi-three.vercel.app';
const click = (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) return false; el.click(); return true; }, sel);
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    for (const locale of ['ar', 'en']) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale });
      await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: HOST, path: '/' }]);
      const page = await ctx.newPage();
      await page.goto(`https://${HOST}/${locale}/pos`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(900);
      const hero = await page.evaluate(() => {
        const box = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return Math.round(b.width); };
        return { hero: box('[data-pos-hero]'), top: box('.phx-top'), row: box('.phx-row'), search: box('.phx-search'), vw: window.innerWidth };
      });
      const added = await click(page, '[data-testid^="pos-product-"]');
      await page.waitForTimeout(500);
      let opened = await click(page, '.dock-cart-tile');
      if (!opened) opened = await click(page, '.pos-cart-bar button, .pos-cart-bar a');
      await page.waitForTimeout(900);
      const paid = await click(page, '[data-testid="pos-pay-open"]');
      await page.waitForTimeout(1200);
      const modal = await page.evaluate(() => {
        const el = document.querySelector('[data-testid="pos-pay-sheet"]') || document.querySelector('[data-testid="pos-cart-window"]');
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { w: Math.round(b.width), h: Math.round(b.height), pctW: Math.round((b.width / window.innerWidth) * 100), pctH: Math.round((b.height / window.innerHeight) * 100), testid: el.getAttribute('data-testid') };
      });
      console.log(w, locale, JSON.stringify({ hero, added, opened, paid, modal }));
      await page.screenshot({ path: `/downloads/shots/MEAS4-${w}-${locale}-pay.png` });
      await ctx.close();
    }
  }
  await b.close();
})();
