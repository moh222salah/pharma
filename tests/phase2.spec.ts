import { expect, test } from "@playwright/test";

const BASE = process.env.PW_BASE_URL ?? "http://localhost:3000";
const OWNER = process.env.P0_OWNER ?? "qa.owner@pharma.local";
const PASS = process.env.P0_OWNER_PASS ?? "";

async function owner(page: any) {
  await page.goto(`${BASE}/ar/login`);
  await page.getByLabel("البريد الإلكتروني").fill(OWNER);
  await page.getByLabel("كلمة المرور").fill(PASS);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/, { timeout: 25000 });
}

async function shift(page: any): Promise<{ id: string; branch_id: string }> {
  let boot = await (await page.request.get(`${BASE}/api/bootstrap`)).json();
  if (!boot.shift?.id) {
    await page.request.post(`${BASE}/api/shifts`, { data: { action: "open", branch_id: boot.branch_id, opening_cash: 0 } });
    boot = await (await page.request.get(`${BASE}/api/bootstrap`)).json();
  }
  return { id: boot.shift.id, branch_id: boot.branch_id };
}

async function itemWithBarcode(page: any, branchId: string, barcode: string) {
  const created = await (await page.request.post(`${BASE}/api/products`, {
    data: {
      name_ar: "صنف باركود", name_en: "Barcode item", sku: `BC-${barcode}`,
      barcode, barcode_manual: true, tax_rate: 0, min_stock: 0, prices: { [branchId]: 25 },
    },
  })).json();
  const id = created.id ?? created.product_id;
  await page.request.post(`${BASE}/api/stock`, {
    data: { branch_id: branchId, product_id: id, batch_no: `BC-${barcode}`, expiry_date: "2028-01-31", qty: 5, cost: 10 },
  });
  return id as string;
}

test.describe("phase 2 vertical slice", () => {
  test("a barcode scan puts the item in the cart", async ({ page }) => {
    await owner(page);
    const s = await shift(page);
    const barcode = "62210000" + Date.now().toString().slice(-4);
    await itemWithBarcode(page, s.branch_id, barcode);
    await page.goto(`${BASE}/ar/pos`);
    await page.getByTestId("pos-search").waitFor();
    await page.waitForTimeout(800);
    await page.locator("body").click({ position: { x: 5, y: 5 } });
    for (const ch of barcode) await page.keyboard.press(`Digit${ch}`);
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("pos-total")).toContainText("25");
  });

  test("an on-account sale charges the customer once, even when the op is resent", async ({ page }) => {
    await owner(page);
    const s = await shift(page);
    const barcode = "62220000" + Date.now().toString().slice(-4);
    const productId = await itemWithBarcode(page, s.branch_id, barcode);
    const phone = "0100" + Date.now().toString().slice(-7);

    const payload = {
      client_id: crypto.randomUUID(), branch_id: s.branch_id, shift_id: s.id,
      lines: [{ product_id: productId, qty: 1, unit_price: 25, tax_rate: 0, line_total: 25, tax_amount: 0, name_snapshot: "صنف باركود" }],
      payments: [{ method: "credit", amount: 25 }],
      customer: { name: "عميل آجل", phone },
      subtotal: 25, discount: 0, tax_total: 0, total: 25, paid_total: 0, change_due: 0,
      created_at: new Date().toISOString(), created_offline: true,
    };
    const op = { op_id: crypto.randomUUID(), seq: Date.now(), type: "sale", occurred_at: new Date().toISOString(), payload };
    const first = await (await page.request.post(`${BASE}/api/sync/push`, { data: { device_id: "spec-credit", ops: [op] } })).json();
    expect(first.results[0].status).toBe("applied");
    const again = await (await page.request.post(`${BASE}/api/sync/push`, { data: { device_id: "spec-credit", ops: [op] } })).json();
    expect(again.results[0].status).toBe("duplicate");

    const boot = await (await page.request.get(`${BASE}/api/bootstrap`)).json();
    const customer = (boot.customers ?? []).find((c: any) => c.phone === phone);
    expect(customer, "the customer exists").toBeTruthy();
    expect(Number(customer.balance), "charged once").toBe(25);

    const sales = await (await page.request.get(`${BASE}/api/sales?limit=50`)).json();
    const mine = sales.sales.filter((x: any) => x.client_id === payload.client_id);
    expect(mine.length, "one invoice").toBe(1);
  });

  test("a sale that names no batch takes the nearest expiry first", async ({ page }) => {
    await owner(page);
    const s = await shift(page);
    const barcode = "62240000" + Date.now().toString().slice(-4);
    const productId = await itemWithBarcode(page, s.branch_id, barcode); // expiry 2028-01-31, qty 5
    await page.request.post(`${BASE}/api/stock`, {
      data: { branch_id: s.branch_id, product_id: productId, batch_no: `BC-LATE-${barcode}`, expiry_date: "2029-05-31", qty: 4, cost: 10 },
    });
    const res = await page.request.post(`${BASE}/api/sales`, {
      data: {
        client_id: crypto.randomUUID(), branch_id: s.branch_id, shift_id: s.id,
        lines: [{ product_id: productId, qty: 1, unit_price: 25, tax_rate: 0, line_total: 25, tax_amount: 0 }],
        payments: [{ method: "cash", amount: 25 }],
        subtotal: 25, discount: 0, tax_total: 0, total: 25, paid_total: 25, change_due: 0,
      },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
    const after = await (await page.request.get(`${BASE}/api/stock?branch_id=${s.branch_id}&limit=5000`)).json();
    const mine = after.batches.filter((b: any) => b.product_id === productId);
    const early = mine.find((b: any) => !b.batch_no.startsWith("BC-LATE"));
    const late = mine.find((b: any) => b.batch_no.startsWith("BC-LATE"));
    expect(early.qty_on_hand, "the nearest expiry went down").toBe(4);
    expect(late.qty_on_hand, "the later batch is untouched").toBe(4);
  });

  test("a named batch is the batch that is deducted", async ({ page }) => {
    await owner(page);
    const s = await shift(page);
    const barcode = "62230000" + Date.now().toString().slice(-4);
    const productId = await itemWithBarcode(page, s.branch_id, barcode);
    // A second, later-expiring batch for the same product.
    await page.request.post(`${BASE}/api/stock`, {
      data: { branch_id: s.branch_id, product_id: productId, batch_no: `BC-LATE-${barcode}`, expiry_date: "2029-01-31", qty: 4, cost: 10 },
    });
    const stock = await (await page.request.get(`${BASE}/api/stock?branch_id=${s.branch_id}&limit=5000`)).json();
    const batches = stock.batches.filter((b: any) => b.product_id === productId);
    const late = batches.find((b: any) => b.batch_no.startsWith("BC-LATE"));
    expect(late).toBeTruthy();

    await page.request.post(`${BASE}/api/sales`, {
      data: {
        client_id: crypto.randomUUID(), branch_id: s.branch_id, shift_id: s.id,
        lines: [{ product_id: productId, batch_id: late.id, qty: 1, unit_price: 25, tax_rate: 0, line_total: 25, tax_amount: 0 }],
        payments: [{ method: "cash", amount: 25 }],
        subtotal: 25, discount: 0, tax_total: 0, total: 25, paid_total: 25, change_due: 0,
      },
    });
    const after = await (await page.request.get(`${BASE}/api/stock?branch_id=${s.branch_id}&limit=5000`)).json();
    const lateAfter = after.batches.find((b: any) => b.id === late.id);
    const otherAfter = after.batches.find((b: any) => b.product_id === productId && b.id !== late.id);
    expect(lateAfter.qty_on_hand, "the named batch went down").toBe(late.qty_on_hand - 1);
    expect(otherAfter.qty_on_hand, "the other batch is untouched").toBe(5);
  });
});
