const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('/tmp/tok-qa', 'utf8').trim();
const HOST = 'localhost:3100';
const OUT = '/downloads/shots';
const errors = [];

(async () => {
  const b = await chromium.launch();

  const open = async (w, h, locale, theme, path) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale });
    await ctx.addCookies([{ name: 'pharma_session', value: tok, domain: 'localhost', path: '/' }]);
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${w}/${locale}: ${m.text()}`); });
    page.on('pageerror', (e) => errors.push(`${w}/${locale}: pageerror ${e.message}`));
    await page.goto(`http://${HOST}/${locale}/${path}`, { waitUntil: 'networkidle' });
    await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); localStorage.setItem('pharma-theme', t); }, theme);
    await page.waitForTimeout(600);
    return { ctx, page };
  };

  const measure = async (page) => page.evaluate(() => {
    const fab = document.querySelector('.tw-fab');
    const svg = fab && fab.querySelector('svg');
    const nav = document.querySelector('nav, .phx-dock, .dock, footer');
    const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), bottom: Math.round(b.bottom) }; };
    return { fab: r(fab), svg: r(svg), nav: r(nav), vh: window.innerHeight, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });

  // 390 phone, light and night
  for (const theme of ['light', 'dark']) {
    const { ctx, page } = await open(390, 844, 'ar', theme, 'pos');
    const m = await measure(page);
    console.log('390', theme, JSON.stringify(m));
    await page.screenshot({ path: `${OUT}/FAB7-390-${theme}.png` });
    // The old entry's footprint, drawn on the frame for comparison only: a dashed 56px disc where
    // the WhatsApp button sat, beside the device as it now stands.
    await page.evaluate(() => {
      const fab = document.querySelector('.tw-fab');
      const b = fab.getBoundingClientRect();
      const ref = document.createElement('div');
      ref.style.cssText = `position:fixed;left:${b.x + b.width / 2 - 28}px;top:${b.y + b.height / 2 - 28}px;width:56px;height:56px;border-radius:50%;border:1.5px dashed rgba(220,38,38,.85);z-index:41;pointer-events:none`;
      const tag = document.createElement('span');
      tag.textContent = '56';
      tag.style.cssText = 'position:absolute;top:-9px;left:50%;transform:translateX(-50%);font:600 9px/1 system-ui;color:#dc2626;background:#fff;padding:1px 3px;border-radius:3px';
      ref.appendChild(tag);
      document.body.appendChild(ref);
    });
    await page.screenshot({ path: `${OUT}/FAB7-390-${theme}-vs56.png` });
    const crop = await page.$('.tw-fab');
    if (crop) await page.screenshot({ path: `${OUT}/FAB7-crop-${theme}.png`, clip: { x: 0, y: Math.max(0, (await measure(page)).fab.y - 18), width: 150, height: 130 } });
    await ctx.close();
  }

  // 1440 laptop
  {
    const { ctx, page } = await open(1440, 900, 'ar', 'light', 'pos');
    const m = await measure(page);
    console.log('1440', JSON.stringify(m));
    await page.screenshot({ path: `${OUT}/FAB7-1440.png` });
    await page.screenshot({ path: `${OUT}/FAB7-crop-1440.png`, clip: { x: 0, y: Math.max(0, m.fab.y - 24), width: 200, height: 160 } });
    await ctx.close();
  }

  // The same device in the تواصل header and in the empty state
  {
    const { ctx, page } = await open(390, 844, 'ar', 'light', 'tawasul');
    await page.screenshot({ path: `${OUT}/FAB7-tawasul-390.png` });
    const marks = await page.evaluate(() => Array.from(document.querySelectorAll('svg[role="img"]')).map((s) => {
      const b = s.getBoundingClientRect();
      return { w: Math.round(b.width), h: Math.round(b.height), x: Math.round(b.x), y: Math.round(b.y) };
    }));
    console.log('tawasul marks', JSON.stringify(marks));
    await ctx.close();
  }

  console.log('CONSOLE ERRORS', JSON.stringify(errors));
  await b.close();
})();
