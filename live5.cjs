const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-prod', 'utf8').trim();
const HOST = 'pharma-phi-three.vercel.app';
const OUT = '/downloads/shots';
const errors = [];
(async () => {
  const b = await chromium.launch();
  const shot = async (name, w, h, locale, theme) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale });
    await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: HOST, path: '/' }]);
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
    page.on('pageerror', (e) => errors.push(`${name}: pageerror ${e.message}`));
    await page.goto(`https://${HOST}/${locale}/pos`, { waitUntil: 'networkidle' });
    await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); localStorage.setItem('pharma-theme', t); }, theme);
    await page.waitForTimeout(800);
    const m = await page.evaluate(() => {
      const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); if (!b.width) return null; return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), w: Math.round(b.width), x: Math.round(b.x) }; };
      const chip = document.querySelector('[data-testid="pos-shift-chip"]');
      const fab = r('.tw-fab'), dock = r('.dock'), bar = r('.pos-cart-bar');
      return { chip: r('[data-testid="pos-shift-chip"]'), chipText: chip ? chip.innerText.replace(/\n/g, ' | ') : null,
               clock: r('[data-testid="pos-clock"]'), fab, dock, bar,
               gap: fab ? ((dock ? dock.top : bar ? bar.top : null) !== null ? (dock ? dock.top : bar.top) - fab.bottom : null) : null,
               overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    console.log(name, JSON.stringify(m));
    await page.screenshot({ path: `${OUT}/${name}.png` });
    await page.screenshot({ path: `${OUT}/${name}-top.png`, clip: { x: 0, y: 0, width: w, height: 300 } });
    await page.screenshot({ path: `${OUT}/${name}-bottom.png`, clip: { x: 0, y: Math.max(0, h - 260), width: w, height: 260 } });
    await ctx.close();
  };
  await shot('LIVE5-390-ar-light', 390, 844, 'ar', 'light');
  await shot('LIVE5-390-ar-dark', 390, 844, 'ar', 'dark');
  await shot('LIVE5-390-en-light', 390, 844, 'en', 'light');
  await shot('LIVE5-1440-ar-light', 1440, 900, 'ar', 'light');
  await shot('LIVE5-1440-ar-dark', 1440, 900, 'ar', 'dark');
  console.log('CONSOLE ERRORS', JSON.stringify(errors));
  await b.close();
})();
