const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-qa-owner', 'utf8').trim();
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-GB' });
  await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'localhost', path: '/' }]);
  const page = await ctx.newPage();
  await page.goto('http://localhost:3100/en/pos', { waitUntil: 'networkidle' });
  const info = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="pos-category-select"]');
    const cs = el ? getComputedStyle(el) : null;
    const chain = [];
    let n = el;
    while (n && chain.length < 6) { chain.push(n.className && n.className.toString().slice(0, 60)); n = n.parentElement; }
    const disc = document.querySelector('[data-testid="header-menu"] .phone-disc');
    return {
      found: !!el,
      bg: cs && cs.backgroundColor, bgImage: cs && cs.backgroundImage.slice(0, 80), blur: cs && cs.backdropFilter, radius: cs && cs.borderRadius,
      chain,
      discBg: disc ? getComputedStyle(disc).backgroundColor : null,
      discColor: disc ? getComputedStyle(disc).color : null,
      menuColor: getComputedStyle(document.querySelector('[data-testid="header-menu"]')).color,
    };
  });
  console.log(JSON.stringify(info, null, 1));
  await b.close();
})();
