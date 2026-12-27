const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-prod', 'utf8').trim();
const HOST = 'pharma-phi-three.vercel.app';
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[1440, 900]]) {
    for (const locale of ['ar', 'en']) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale });
      await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: HOST, path: '/' }]);
      const page = await ctx.newPage();
      await page.goto(`https://${HOST}/${locale}/pos`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(900);
      const hero = await page.evaluate(() => {
        const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), w: Math.round(b.width), y: Math.round(b.y), h: Math.round(b.height) }; };
        const heroEl = document.querySelector('[data-pos-hero]');
        const heroBox = heroEl ? heroEl.getBoundingClientRect() : null;
        const inner = document.querySelector('.phx-top');
        return { hero: heroBox ? Math.round(heroBox.width) : null, top: inner ? Math.round(inner.getBoundingClientRect().width) : null,
                 search: r('.phx-search'), row: r('.phx-row'), vw: window.innerWidth };
      });
      // open a basket and the payment window
      await page.click('[data-testid^="pos-product-"]');
      await page.waitForTimeout(400);
      const tile = await page.$('.dock-cart-tile');
      if (tile) await tile.click(); else await page.click('text=السلة');
      await page.waitForTimeout(800);
      await page.click('[data-testid="pos-pay-open"]').catch((e) => console.log('pay click failed', e.message.slice(0,60)));
      await page.waitForTimeout(900);
      const modal = await page.evaluate(() => {
        const cands = Array.from(document.querySelectorAll('[role="dialog"], .cart-window, [data-testid="pos-pay-sheet"], [data-testid*="pay"]'));
        const out = cands.map((el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); if (cs.display === 'none' || b.width < 50) return null; return { tag: el.tagName.toLowerCase(), testid: el.getAttribute('data-testid'), cls: (el.className || '').toString().slice(0, 60), w: Math.round(b.width), h: Math.round(b.height), x: Math.round(b.x), y: Math.round(b.y) }; }).filter(Boolean);
        return { vw: window.innerWidth, vh: window.innerHeight, dialogs: out };
      });
      console.log(w, locale, JSON.stringify({ hero, modal }));
      await page.screenshot({ path: `/downloads/shots/MEAS2-${w}-${locale}-pay.png` });
      await ctx.close();
    }
  }
  await b.close();
})();
