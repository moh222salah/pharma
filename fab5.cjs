const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-qa-owner', 'utf8').trim();
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, locale: 'ar' });
  await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'localhost', path: '/' }]);
  const page = await ctx.newPage();
  await page.goto('http://localhost:3100/ar/pos', { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  const out = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="dock-tawasul"]');
    const res = [];
    for (let bottom = 90; bottom <= 240; bottom += 10) {
      el.style.bottom = bottom + 'px';
      const r = el.getBoundingClientRect();
      const stack = document.elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2).filter((n) => !el.contains(n));
      const btn = stack.find((n) => n.tagName === 'BUTTON' || n.closest('button'));
      res.push({ bottom, under: stack[0] ? (stack[0].className || stack[0].tagName).toString().slice(0, 34) : null, button: !!btn });
    }
    return res;
  });
  console.log(out.filter((r) => !r.button).map((r) => `${r.bottom}:${r.under}`).join('\n'));
  await b.close();
})();
