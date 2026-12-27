const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-prod', 'utf8').trim();
const HOST = 'pharma-phi-three.vercel.app';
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
      await page.locator('[data-testid^="pos-product-"]').first().click();
      await page.waitForTimeout(500);
      const tile = await page.$('.dock-cart-tile');
      if (tile) { await tile.click(); } else {
        const bar = await page.$('.pos-cart-bar button, .pos-cart-bar a');
        if (bar) await bar.click();
      }
      await page.waitForTimeout(900);
      const pay = await page.$('[data-testid="pos-pay-open"]');
      if (pay) await pay.click(); else console.log('no pay button', w, locale);
      await page.waitForTimeout(1000);
      const modal = await page.evaluate(() => {
        const el = document.querySelector('[data-testid="pos-pay-sheet"], [data-testid="pos-cart-window"]');
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { w: Math.round(b.width), h: Math.round(b.height), x: Math.round(b.x), y: Math.round(b.y), vw: window.innerWidth, vh: window.innerHeight,
                 pctW: Math.round((b.width / window.innerWidth) * 100), pctH: Math.round((b.height / window.innerHeight) * 100), cls: (el.className||'').toString().slice(0,40), testid: el.getAttribute('data-testid') };
      });
      console.log(w, locale, JSON.stringify({ hero, modal }));
      await page.screenshot({ path: `/downloads/shots/MEAS3-${w}-${locale}-pay.png` });
      await ctx.close();
    }
  }
  await b.close();
})();
