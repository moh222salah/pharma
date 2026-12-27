const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-qa-owner', 'utf8').trim();
(async () => {
  const b = await chromium.launch();
  const run = async (w, h, label) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'ar' });
    await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'localhost', path: '/' }]);
    const page = await ctx.newPage();
    await page.goto('http://localhost:3100/ar/pos', { waitUntil: 'networkidle' });
    await page.waitForTimeout(300);
    const res = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="dock-tawasul"]');
      const hits = [];
      const buttons = [...document.querySelectorAll('button, a')].filter((n) => !el.contains(n) && n.offsetParent);
      for (let bottom = 60; bottom <= 260; bottom += 6) {
        el.style.bottom = bottom + 'px';
        const r = el.getBoundingClientRect();
        let overlap = 0;
        for (const btn of buttons) {
          const br = btn.getBoundingClientRect();
          const ox = Math.max(0, Math.min(r.right, br.right) - Math.max(r.left, br.left));
          const oy = Math.max(0, Math.min(r.bottom, br.bottom) - Math.max(r.top, br.top));
          if (ox > 0 && oy > 0) overlap = Math.max(overlap, ox * oy);
        }
        hits.push({ bottom, overlap });
      }
      return hits.filter((x) => x.overlap === 0).map((x) => x.bottom);
    });
    console.log(label, 'clear offsets:', res.join(',') || 'none');
    await ctx.close();
  };
  await run(390, 844, '390');
  await run(1440, 1000, '1440');
  await b.close();
})();
