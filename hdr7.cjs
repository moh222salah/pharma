const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-qa', 'utf8').trim();
const OUT = '/downloads/shots';
const errors = [];

(async () => {
  const b = await chromium.launch();
  const shot = async (name, w, h, locale, theme, clipTop) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale });
    await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'localhost', path: '/' }]);
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
    page.on('pageerror', (e) => errors.push(`${name}: pageerror ${e.message}`));
    await page.goto('http://localhost:3100/' + locale + '/pos', { waitUntil: 'networkidle' });
    await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); localStorage.setItem('pharma-theme', t); }, theme);
    await page.waitForTimeout(700);
    const info = await page.evaluate(() => {
      const chip = document.querySelector('[data-testid="pos-shift-chip"]');
      const clock = document.querySelector('[data-testid="pos-clock"]');
      const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
      return { chip: r(chip), clock: r(clock), text: chip ? chip.innerText.replace(/\n/g, ' | ') : null,
               overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    console.log(name, JSON.stringify(info));
    await page.screenshot({ path: `${OUT}/${name}.png` });
    if (clipTop) await page.screenshot({ path: `${OUT}/${name}-top.png`, clip: { x: 0, y: 0, width: w, height: clipTop } });
    await ctx.close();
  };

  await shot('HDR7-390-ar-light', 390, 844, 'ar', 'light', 300);
  await shot('HDR7-390-ar-dark', 390, 844, 'ar', 'dark', 300);
  await shot('HDR7-390-en-light', 390, 844, 'en', 'light', 300);
  await shot('HDR7-1440-ar-light', 1440, 900, 'ar', 'light', 240);
  await shot('HDR7-1440-ar-dark', 1440, 900, 'ar', 'dark', 240);
  console.log('CONSOLE ERRORS', JSON.stringify(errors));
  await b.close();
})();
