const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const tok = fs.readFileSync('/tmp/tok-qa-owner', 'utf8').trim();
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar-EG' });
  await c.addCookies([{ name: 'pharma_session', value: tok, domain: 'localhost', path: '/' }]);
  const p = await c.newPage();
  const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://localhost:3100/ar/products', { waitUntil: 'networkidle' });
  await p.waitForTimeout(1200);

  async function scan(code) {
    await p.click('[data-testid="products-scan-open"]', { force: true });
    await p.waitForTimeout(900);
    await p.click('text=إدخال الكود يدويًا');
    await p.waitForTimeout(400);
    const inp = p.locator('input[type="text"], input[inputmode]').last();
    await inp.fill(code);
    await p.waitForTimeout(200);
    await p.keyboard.press('Enter');
    await p.waitForTimeout(1800);
  }

  // A) the carton: 14-digit padded read of a 13-digit printed bar
  await scan('62240009387069');
  await p.screenshot({ path: '/downloads/shots/SCAN12-after-known-390.png' });
  const noteA = await p.locator('[data-testid="scan-note"]').innerText().catch(() => '(no note)');
  const cardA = await p.locator('.is-scanned').count();
  const formOpenA = await p.locator('text=صنف جديد').count();

  await p.goto('http://localhost:3100/ar/products', { waitUntil: 'networkidle' });
  await p.waitForTimeout(900);
  // B) a padded code with no item: the form must show the printed 13 digits
  await scan('06224001111112');
  await p.waitForTimeout(900);
  await p.screenshot({ path: '/downloads/shots/SCAN13-after-new-390.png' });
  const barcodeVal = await p.locator('input[name="barcode"], input[id*="barcode"]').first().inputValue().catch(() => '(none)');
  console.log(JSON.stringify({ noteA, cardA, formOpenA, barcodeVal, errs }, null, 1));
  await b.close();
})();
