import { test, expect, chromium, type BrowserContext, type Page } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = process.env.PW_BASE_URL || "http://localhost:3000";
const email = process.env.P0_OWNER!;
const password = process.env.P0_OWNER_PASS!;

test.setTimeout(300_000);

async function login(page: Page) {
  await page.goto(base + "/ar/login");
  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByLabel("كلمة المرور").fill(password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/);
}

/** The till takes a sale in two steps: open the cart, then the payment sheet. */
async function checkout(page: Page) {
  await page.locator('[data-testid="pos-float-cart"]:visible, [data-testid="pos-cart-bar"]:visible').first().click();
  await page.getByTestId("pos-pay-open").click();
}

async function warm(page: Page) {
  await page.goto(base + "/ar/pos");
  await page.getByTestId("pos-search").waitFor();
  await page.waitForFunction(async () => {
    if (!navigator.serviceWorker.controller) return false;
    const name = (await caches.keys()).find((k) => k.endsWith("-pages"));
    if (!name) return false;
    const cache = await caches.open(name);
    const keys = await cache.keys();
    return keys.some((r) => new URL(r.url).pathname.endsWith("/pos"));
  }, null, { timeout: 40000 });
  // The shift screen is used while offline too, so it is cached on the way in.
  await page.goto(base + "/ar/shifts");
  await page.waitForTimeout(800);
  await page.goto(base + "/ar/pos");
  await page.getByTestId("pos-search").waitFor();
}

test("survival: a full offline day survives a device restart and syncs exactly once", async () => {
  const T0 = Date.now();
  const mark = (label: string) => console.log(`[survival ${((Date.now() - T0) / 1000).toFixed(1)}s] ${label}`);
  const dir = mkdtempSync(join(tmpdir(), "pharma-device-"));
  let ctx: BrowserContext = await chromium.launchPersistentContext(dir, { viewport: { width: 1440, height: 900 } });
  let page = ctx.pages()[0] ?? (await ctx.newPage());

  await login(page);
  // Open the shift with an opening cash amount.
  const boot0 = await (await page.request.get(base + "/api/bootstrap")).json();
  if (!boot0.shift?.id) {
    await page.request.post(base + "/api/shifts", { data: { action: "open", branch_id: boot0.branch_id, opening_cash: 200 } });
  }
  mark("logged in");

  // Ten items of this test's own, so the run never seeds batches onto a real shelf.
  let seed = await (await page.request.get(base + "/api/bootstrap")).json();
  const madeHere: string[] = [];
  const stamp0 = Date.now().toString().slice(-6);
  for (let n = 1; n <= 4; n += 1) {
    const made = await (await page.request.post(base + "/api/products", {
      data: {
        name_ar: `صنف تحقق ${n}`, name_en: `Verification item ${n}`, sku: `SURV-${stamp0}-${n}`,
        tax_rate: 0, min_stock: 0, prices: { [seed.branch_id]: 10 },
      },
    })).json();
    if (made.id) madeHere.push(made.id);
  }
  seed = await (await page.request.get(base + "/api/bootstrap")).json();
  const own = seed.products.filter((p: any) => madeHere.includes(p.id));
  expect(own.length, "the run has its own items").toBe(4);
  const stamp = Date.now().toString().slice(-6);
  for (const [i, product] of own.entries()) {
    await page.request.post(base + "/api/stock", {
      data: {
        branch_id: seed.branch_id, product_id: product.id, batch_no: `SURV-${stamp}-${i}`,
        expiry_date: "2028-06-30", qty: 10, cost: 5,
      },
    });
  }
  await page.waitForTimeout(500);
  const boot = await (await page.request.get(base + "/api/bootstrap")).json();
  const branchId = boot.branch_id;
  const before = await (await page.request.get(`${base}/api/stock?branch_id=${branchId}`)).json();
  const stockBefore = new Map<string, number>();
  for (const b of before.on_hand) stockBefore.set(b.product_id, b.qty_on_hand);

  const sellable = boot.products.filter((p: any) => madeHere.includes(p.id) && p.stock >= 2).slice(0, 4);
  expect(sellable.length).toBe(4);

  mark("seeded");
  // The till is loaded while the network is still up, so its cached catalogue is the one the
  // offline day sells from. Warming before the stock exists would leave it blind offline.
  await warm(page);
  mark("till warm");
  // ---- the day runs with no network ----
  await ctx.setOffline(true);
  await page.reload();
  await page.getByTestId("pos-search").waitFor();

  const sold: { sku: string; productId: string; qty: number; total: number }[] = [];
  for (const product of sellable) {
    mark(`item ${product.sku} start`);
    await page.getByTestId("pos-search").fill(product.sku);
    const card = page.getByTestId(`pos-product-${product.sku}`);
    await card.click();
    await checkout(page);
    const totalText = await page.getByTestId("pos-total").innerText();
    const total = Number(totalText.replace(/[^\d.]/g, "").split(".").slice(0, 2).join("."));
    mark(`item ${product.sku} total read`);
    await page.getByTestId("pos-complete").click();
    mark(`item ${product.sku} completed`);
    await expect(page.getByTestId("receipt")).toBeVisible();
    sold.push({ sku: product.sku, productId: product.id, qty: 1, total });
    await page.getByTestId("receipt-close").click();
  }

  // A return of one unit from the last invoice, still offline.
  await page.getByTestId("pos-search").fill(sellable[0].sku);
  await page.getByTestId(`pos-product-${sellable[0].sku}`).click();
  await checkout(page);
  await page.getByTestId("pos-complete").click();
  await expect(page.getByTestId("receipt")).toBeVisible();
  await page.getByTestId("return-last").click();
  await page.getByTestId("receipt-close").click();
  sold.push({ sku: sellable[0].sku, productId: sellable[0].id, qty: 1, total: 0 });

  // A cash expense from the drawer.
  await page.locator('[data-testid="pos-float-cart"]:visible, [data-testid="pos-cart-bar"]:visible').first().click();
  await page.getByTestId("cash-expense").click();
  await page.getByPlaceholder("المبلغ").fill("50");
  await page.getByPlaceholder("سبب الإرجاع").fill("مصروف تشغيل");
  await page.getByTestId("expense-save").click();
  await expect(page.getByText("اتسجل المصروف على الجهاز")).toBeVisible();

  // Close the shift with a shortage, offline.
  await page.goto(base + "/ar/shifts");
  await page.getByTestId("shift-counted").waitFor();
  await page.getByTestId("shift-counted").fill("100");
  await page.getByTestId("shift-close").click();
  await expect(page.getByText("اتقفلت على الجهاز").first()).toBeVisible();

  mark("offline day done");
  // ---- the device is restarted ----
  await ctx.close();
  ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 1440, height: 900 } });
  page = ctx.pages()[0] ?? (await ctx.newPage());
  await ctx.setOffline(true);
  await page.goto(base + "/ar/pos");
  await page.getByTestId("pos-search").waitFor();
  let pendingBefore = "";
  for (let i = 0; i < 20; i += 1) {
    pendingBefore = await page.getByTestId("pos-pending").innerText();
    if (/\d+/.test(pendingBefore)) break;
    await page.waitForTimeout(300);
  }
  expect(pendingBefore, "the queue survived the restart").toMatch(/\d+/);

  mark("device restarted");
  // ---- the network comes back ----
  await ctx.setOffline(false);
  await page.waitForFunction(async () => {
    const res = await fetch("/api/bootstrap", { cache: "no-store" });
    return res.ok;
  }, null, { timeout: 30000 });
  await page.waitForTimeout(2000);
  for (let i = 0; i < 60; i += 1) {
    const text = await page.getByTestId("pos-pending").innerText();
    if (!/\d+/.test(text)) break;
    await page.waitForTimeout(500);
  }
  const pendingAfter = await page.getByTestId("pos-pending").innerText();
  // Name what is still waiting and why, so a red run says more than a count.
  const stuck = await page.evaluate(async () => {
    const out: unknown[] = [];
    for (const { name } of await indexedDB.databases()) {
      const db: IDBDatabase = await new Promise((ok) => { const r = indexedDB.open(name!); r.onsuccess = () => ok(r.result); });
      for (const store of Array.from(db.objectStoreNames).filter((n) => /outbox|queue|ops/i.test(n))) {
        const rows: any[] = await new Promise((ok) => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => ok(r.result); });
        out.push(...rows.map((o) => ({ type: o.type, seq: o.seq, status: o.status, code: o.code ?? o.error ?? o.last_error })));
      }
      db.close();
    }
    return out;
  });
  expect(pendingAfter, `everything is synced: ${JSON.stringify(stuck)}`).not.toMatch(/\d/);

  mark("synced");
  // ---- a deliberate duplicate send of the first invoice ----
  const sales = await (await page.request.get(`${base}/api/sales?limit=200`)).json();
  const offlineSales = sales.sales.filter((s: any) => s.created_offline === true);
  const first = offlineSales[0];
  const dup = await page.request.post(`${base}/api/sales`, {
    data: {
      client_id: first.client_id, branch_id: branchId, shift_id: first.shift_id ?? undefined,
      lines: [], payments: [], subtotal: 0, discount: 0, tax_total: 0, total: 0, paid_total: 0, change_due: 0,
    },
  });
  const dupBody = await dup.json();
  expect(dupBody.duplicate, "the duplicate send is ignored").toBeTruthy();

  mark("duplicate checked");
  // ---- match invoices, stock and cash ----
  const after = await (await page.request.get(`${base}/api/stock?branch_id=${branchId}`)).json();
  const stockAfter = new Map<string, number>();
  for (const b of after.on_hand) stockAfter.set(b.product_id, b.qty_on_hand);

  const expectedSold = new Map<string, number>();
  for (const s of sold) expectedSold.set(s.productId, (expectedSold.get(s.productId) ?? 0) + s.qty);
  expectedSold.set(sellable[0].id, (expectedSold.get(sellable[0].id) ?? 0) - 1); // the return put one back

  for (const [productId, qty] of expectedSold) {
    const delta = (stockBefore.get(productId) ?? 0) - (stockAfter.get(productId) ?? 0);
    // The failure message has to carry enough to tell a product bug from a test assumption:
    // what the shelf was, what it is, what this run says it sold, and every line it created.
    expect(
      delta,
      [
        `stock moved by ${delta} where the run says it sold ${qty} for ${productId}`,
        `before=${stockBefore.get(productId) ?? 0} after=${stockAfter.get(productId) ?? 0}`,
        `sold=${JSON.stringify(sold.filter((x: any) => x.productId === productId))}`,
      ].join(" | "),
    ).toBe(qty);
  }

  const finalSales = await (await page.request.get(`${base}/api/sales?limit=200`)).json();
  const byClient = new Map<string, number>();
  for (const s of finalSales.sales) byClient.set(s.client_id, (byClient.get(s.client_id) ?? 0) + 1);
  expect([...byClient.values()].every((n) => n === 1), "no invoice stored twice").toBeTruthy();
  expect(finalSales.sales.length).toBeGreaterThanOrEqual(sales.sales.length);

  const shiftsNow = await (await page.request.get(`${base}/api/shifts`)).json();
  const closedShift = shiftsNow.history.find((s: any) => s.status === "closed");
  const cash = await (await page.request.get(`${base}/api/cash?shift_id=${closedShift.id}`)).json();
  const expense = cash.movements.find((m: any) => m.kind === "expense" && Number(m.amount) === 50);
  expect(expense, "the offline cash expense reached the server").toBeTruthy();

  const refunded = (await (await page.request.get(`${base}/api/sales?limit=50`)).json()).sales
    .filter((x: any) => x.status === "partially_refunded" || x.status === "refunded");
  expect(refunded.length, "the offline return reached the server").toBeGreaterThan(0);

  const shifts = await (await page.request.get(`${base}/api/shifts`)).json();
  const closed = shifts.history.find((s: any) => s.status === "closed");
  expect(closed, "the offline close reached the server").toBeTruthy();
  expect(Number(closed.expected_cash)).toBeGreaterThan(0);

  // The run retires what it created, so no test item is left on the owner's screens.
  for (const id of madeHere) {
    await page.request.patch(base + "/api/products", { data: { id, active: false } });
  }

  await ctx.close();
});
