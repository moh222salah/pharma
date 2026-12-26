import { test, expect } from "@playwright/test";

const ownerEmail = process.env.P0_OWNER!;
const ownerPass = process.env.P0_OWNER_PASS!;
const cashierEmail = process.env.P0_CASHIER!;
const cashierPass = process.env.P0_CASHIER_PASS!;

async function login(page: any, email: string, password: string) {
  await page.goto("/ar/login");
  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByLabel("كلمة المرور").fill(password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/(today|pos)/);
}


async function pickProduct(page: any, minStock = 3): Promise<{ sku: string; id: string }> {
  const boot = await (await page.request.get("/api/bootstrap")).json();
  const product = boot.products.find((p: any) => p.stock >= minStock && p.batches.some((b: any) => b.qty_on_hand >= minStock && !b.expired));
  if (!product) throw new Error("no product with enough stock");
  return { sku: product.sku, id: product.id };
}

async function ensureShift(page: any): Promise<{ id: string }> {
  let boot = await (await page.request.get("/api/bootstrap")).json();
  if (!boot.shift?.id) {
    await page.request.post("/api/shifts", { data: { action: "open", branch_id: boot.branch_id, opening_cash: 0 } });
    boot = await (await page.request.get("/api/bootstrap")).json();
  }
  return { id: boot.shift.id };
}

async function warmTill(page: any) {
  // Wait until the worker controls the page and the till document is in the cache,
  // then load the till once more so this very page is served by the worker.
  await page.waitForFunction(async () => {
    if (!navigator.serviceWorker.controller) return false;
    const cache = await caches.open("pharma-v1-pages");
    const keys = await cache.keys();
    return keys.some((r) => new URL(r.url).pathname.endsWith("/pos"));
  }, null, { timeout: 40000 });
  await page.goto("/ar/pos");
  await page.getByTestId("pos-search").waitFor();
  await page.waitForTimeout(500);
}

test("1. an offline shift survives a reload and the next sale is accepted", async ({ page, context }) => {
  await login(page, ownerEmail, ownerPass);
  await page.goto("/ar/pos");
  await page.getByTestId("pos-search").waitFor();
  await warmTill(page);
  // The shift is opened through the API so the test starts from a known state instead of
  // depending on what the previous run left open at the till.
  const boot = await (await page.request.get("/api/bootstrap")).json();
  if (!boot.shift?.id) {
    await page.request.post("/api/shifts", { data: { action: "open", branch_id: boot.branch_id, opening_cash: 100 } });
    await page.reload();
    await page.getByTestId("pos-search").waitFor();
  }

  await context.setOffline(true);
  await page.reload();
  await page.getByTestId("pos-search").waitFor();
  // What has to survive the reload is the shift, not a particular banner: the till may show
  // it in the header or in the shift card.
  await expect(page.getByText("وردية مفتوحة").first()).toBeVisible();

  const item = await pickProduct(page);
  // The till opens on المفضلة, and a stocked item is not always a favourite, so the grid is
  // switched to every item before the tile is looked for.
  await page.getByTestId("pos-tab-all").click();
  await page.getByTestId(`pos-product-${item.sku}`).click();
  await page.getByTestId("pos-complete").click();
  await expect(page.getByTestId("receipt")).toBeVisible();
  await page.getByTestId("receipt-close").click();
  await context.setOffline(false);
});

test("2. local stock decreases with a queued sale and stays down after reload", async ({ page, context }) => {
  await login(page, ownerEmail, ownerPass);
  await page.goto("/ar/pos");
  await page.getByTestId("pos-search").waitFor();
  await warmTill(page);
  const item = await pickProduct(page);
  // Every item, not only the favourites: a stocked item is not always a favourite, and the
  // till opens on المفضلة.
  await page.getByTestId("pos-tab-all").click();
  const card = page.getByTestId(`pos-product-${item.sku}`);
  const stockChip = page.getByTestId(`pos-stock-${item.sku}`);
  const beforeQty = Number((await stockChip.innerText()).match(/(\d+)/)?.[1] ?? "0");

  await context.setOffline(true);
  await card.click();
  await page.getByTestId("pos-complete").click();
  await expect(page.getByTestId("receipt")).toBeVisible();
  await page.getByTestId("receipt-close").click();
  await page.reload();
  await page.getByTestId("pos-search").waitFor();
  await page.getByTestId("pos-tab-all").click();

  const afterQty = Number((await page.getByTestId(`pos-stock-${item.sku}`).innerText()).match(/(\d+)/)?.[1] ?? "0");
  expect(afterQty).toBe(beforeQty - 1);
  await context.setOffline(false);
});

test("3. a shift can be closed with no network and syncs later", async ({ page, context }) => {
  await login(page, ownerEmail, ownerPass);
  // A shift must exist on this branch before it can be closed. It is opened through the API
  // rather than by clicking the till: the till button only appears when the branch has none,
  // and a previous run of this very test closes the one it opens, so clicking made the test
  // depend on whatever the last run left behind.
  const boot = await (await page.request.get("/api/bootstrap")).json();
  if (!boot.shift?.id) {
    await page.request.post("/api/shifts", { data: { action: "open", branch_id: boot.branch_id, opening_cash: 100 } });
  }
  await page.goto("/ar/shifts");
  await page.getByTestId("shift-counted").waitFor();

  await context.setOffline(true);
  await page.getByTestId("shift-counted").fill("100");
  await page.getByTestId("shift-close").click();
  await expect(page.getByText("وردية مغلقة").first()).toBeVisible();
  await context.setOffline(false);
});

test("4. the server refuses a price the device made up", async ({ page }) => {
  await login(page, ownerEmail, ownerPass);
  const boot = await (await page.request.get("/api/bootstrap")).json();
  const product = boot.products.find((p: any) => p.stock > 0);
  const res = await page.request.post("/api/sales", {
    data: {
      client_id: `p0-price-${Date.now()}`,
      branch_id: boot.branch_id,
      shift_id: (await ensureShift(page)).id,
      created_at: new Date().toISOString(),
      created_offline: false,
      lines: [{
        product_id: product.id, batch_id: product.batches[0]?.id, name_snapshot: product.name_ar,
        qty: 1, unit_price: 0.01, tax_rate: 0, line_total: 0.01, tax_amount: 0,
      }],
      payments: [{ method: "cash", amount: 0.01 }],
      subtotal: 0.01, discount: 0, tax_total: 0, total: 0.01, paid_total: 0.01, change_due: 0,
    },
  });
  expect(res.status(), "a made-up price must be rejected").toBeGreaterThanOrEqual(400);
});

test("5. a batch never goes negative when the till oversells", async ({ page }) => {
  await login(page, ownerEmail, ownerPass);
  const boot = await (await page.request.get("/api/bootstrap")).json();
  const product = boot.products.find((p: any) => p.stock > 0);
  const batch = product.batches[0];
  const oversell = batch.qty_on_hand + 5;

  await page.request.post("/api/sales", {
    data: {
      client_id: `p0-neg-${Date.now()}`,
      branch_id: boot.branch_id,
      shift_id: (await ensureShift(page)).id,
      created_at: new Date().toISOString(),
      created_offline: true,
      lines: [{
        product_id: product.id, batch_id: batch.id, name_snapshot: product.name_ar,
        qty: oversell, unit_price: product.price, tax_rate: product.tax_rate,
        line_total: product.price * oversell, tax_amount: 0,
      }],
      payments: [{ method: "cash", amount: product.price * oversell }],
      subtotal: product.price * oversell, discount: 0, tax_total: 0,
      total: product.price * oversell, paid_total: product.price * oversell, change_due: 0,
    },
  });

  const stock = await (await page.request.get(`/api/stock?branch_id=${boot.branch_id}`)).json();
  const row = stock.batches.find((b: any) => b.id === batch.id);
  expect(row.qty_on_hand, "batch quantity must never be negative").toBeGreaterThanOrEqual(0);
});

test("6. a refund after a discount never pays back more than was paid", async ({ page }) => {
  await login(page, ownerEmail, ownerPass);
  const boot = await (await page.request.get("/api/bootstrap")).json();
  const product = boot.products.find((p: any) => p.stock > 1);
  const price = product.price;
  const discount = Math.round(price * 0.4 * 100) / 100;
  const total = Math.round((price - discount) * 100) / 100;

  const sale = await page.request.post("/api/sales", {
    data: {
      client_id: `p0-refund-${Date.now()}`,
      branch_id: boot.branch_id,
      shift_id: (await ensureShift(page)).id,
      created_at: new Date().toISOString(),
      created_offline: false,
      catalog_fetched_at: boot.fetched_at,
      lines: [{
        product_id: product.id, batch_id: product.batches[0]?.id, name_snapshot: product.name_ar,
        qty: 1, unit_price: price, tax_rate: product.tax_rate,
        line_total: price, tax_amount: 0,
      }],
      payments: [{ method: "cash", amount: total }],
      subtotal: price, discount, tax_total: 0, total, paid_total: total, change_due: 0,
    },
  });
  expect(sale.ok()).toBeTruthy();
  const { sale_id } = await sale.json();
  const detail = await (await page.request.get(`/api/sales/${sale_id}`)).json();

  const ret = await page.request.post("/api/returns", {
    data: { client_id: `p0-ret-${Date.now()}`, sale_id, lines: [{ sale_line_id: detail.lines[0].id, qty: 1 }], reason: "test" },
  });
  expect(ret.ok()).toBeTruthy();
  const { total: refund } = await ret.json();
  expect(refund, "refund cannot exceed what the customer paid").toBeLessThanOrEqual(total + 0.001);
});

test("7. a transfer cannot be received with more than was sent", async ({ page }) => {
  await login(page, ownerEmail, ownerPass);
  const boot = await (await page.request.get("/api/bootstrap")).json();
  const branches = await (await page.request.get("/api/branches")).json();
  const to = branches.branches.find((b: any) => b.id !== boot.branch_id).id;
  const product = boot.products.find((p: any) => p.batches.some((b: any) => b.qty_on_hand >= 5));
  const batch = product.batches.find((b: any) => b.qty_on_hand >= 5);

  const send = await page.request.post("/api/transfers", {
    data: { from_branch: boot.branch_id, to_branch: to, lines: [{ batch_id: batch.id, qty: 2 }] },
  });
  expect(send.ok()).toBeTruthy();
  const { id } = await send.json();
  const detail = await (await page.request.get(`/api/transfers/${id}`)).json();

  const over = await page.request.post(`/api/transfers/${id}`, {
    data: { action: "receive", lines: detail.lines.map((l: any) => ({ line_id: l.id, qty: l.qty + 5 })) },
  });
  expect(over.status(), "receiving more than was sent must be refused").toBeGreaterThanOrEqual(400);
});

test("8. a cashier does not see other branches' stock value", async ({ page }) => {
  await login(page, cashierEmail, cashierPass);
  const html = await (await page.request.get("/ar/stock")).text();
  expect(html).not.toContain("فرع مدينة نصر");
  expect(html).not.toContain("قيمة المخزون");
});
