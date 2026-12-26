import { chromium } from 'playwright';
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await c.newPage();
const errs = []; p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('https://pharma-phi-three.vercel.app/ar/login', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.waitForTimeout(6000);
const st = await p.evaluate(async () => ({
  controlled: !!navigator.serviceWorker.controller,
  keys: await caches.keys(),
  regs: (await navigator.serviceWorker.getRegistrations()).map(r => r.active?.scriptURL),
}));
console.log(JSON.stringify(st), 'errs', errs.length);
await p.screenshot({ path: '/downloads/shots/LIVE-login-390.png' });
await b.close();
