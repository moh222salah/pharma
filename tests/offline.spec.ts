import { test, expect } from "@playwright/test";

const email = process.env.E2E_EMAIL!;
const password = process.env.E2E_PASSWORD!;

/**
 * Proves the offline path end to end against a running deployment:
 * a sale completed with the network disabled, then the same sale landing on the server
 * after the connection returns, with no duplicate.
 */
/** Selling needs an open shift; this opens one when the account has none. */
async function ensureShift(page: import("@playwright/test").Page) {
  const boot = await (await page.request.get("/api/bootstrap")).json();
  if (!boot.shift?.id) {
    await page.request.post("/api/shifts", { data: { action: "open", branch_id: boot.branch_id, opening_cash: 0 } });
  }
}

test("sale completes offline and syncs once on reconnect", async ({ page, context }) => {
  test.skip(!email || !password, "E2E_EMAIL / E2E_PASSWORD not set");
  test.setTimeout(90_000);

  await page.goto("/ar/login");
  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByLabel("كلمة المرور").fill(password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/(today|pos)/);

  await page.goto("/ar/pos");
  await page.getByTestId("pos-search").waitFor();

  // A shift must be open before selling; open one if the banner is showing.
  const openShiftButton = page.getByRole("button", { name: "فتح وردية" });
  if (await openShiftButton.isVisible().catch(() => false)) {
    await openShiftButton.click();
    await expect(page.getByText("وردية مفتوحة").first()).toBeVisible();
  }

  // Wait for the service worker to control the page, then load once more so the
  // document and its chunks are cached for a fully offline open.
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForTimeout(1500);
  await page.reload();
  await page.getByTestId("pos-search").waitFor();
  await page.waitForTimeout(1500);

  const before = await (await page.request.get("/api/sales?limit=200")).json();
  const countBefore = before.sales.length;
  await ensureShift(page);
  const boot = await (await page.request.get("/api/bootstrap")).json();
  const item = boot.products.find((p: any) => p.stock >= 1 && p.batches.some((b: any) => b.qty_on_hand >= 1 && !b.expired));
  expect(item, "the branch needs one sellable item").toBeTruthy();

  // --- network off ---
  await context.setOffline(true);

  await page.reload();
  await expect(page.getByTestId("pos-search")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("connection-dot").filter({ visible: true })).toHaveAttribute("data-online", "0");

  // Any item with stock: naming one would fail as soon as earlier runs had sold it out.
  await page.getByTestId("pos-search").fill(item.sku);
  const product = page.getByTestId(`pos-product-${item.sku}`);
  await expect(product).toBeVisible();
  await product.click();

  await page.locator('[data-testid="pos-float-cart"]:visible, [data-testid="pos-cart-bar"]:visible').first().click();
  await page.getByTestId("pos-pay-open").click();
  await page.getByTestId("pos-complete").click();

  await expect(page.getByTestId("receipt")).toBeVisible();
  await expect(page.getByTestId("pos-pending")).toContainText("بانتظار المزامنة");
  await page.screenshot({ path: "test-results/offline-sale.png", fullPage: false });
  await page.getByTestId("receipt-close").click();

  // --- network back ---
  await context.setOffline(false);

  let synced: any = null;
  for (let i = 0; i < 20; i += 1) {
    const res = await page.request.get("/api/sales?limit=200");
    const data = await res.json();
    synced = (data.sales ?? []).find((s: any) => s.created_offline === true);
    if (synced && data.sales.length > countBefore) break;
    await page.waitForTimeout(1500);
  }

  expect(synced, "the offline sale should exist on the server").toBeTruthy();
  expect(Number(synced.total)).toBeGreaterThan(0);
  expect(synced.line_count).toBe(1);

  const after = await (await page.request.get("/api/sales?limit=500")).json();
  const sales = after.sales ?? [];
  // Exactly one receipt for this sale, and none stored twice.
  expect(sales.filter((s: any) => s.client_id === synced.client_id).length).toBe(1);
  expect(Number(after.total)).toBeGreaterThanOrEqual(countBefore + 1);
  expect(new Set(sales.map((s: any) => s.client_id)).size).toBe(sales.length);
  await page.screenshot({ path: "test-results/after-sync.png" });
});
