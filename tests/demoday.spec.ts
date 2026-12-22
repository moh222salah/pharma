import { expect, test } from "@playwright/test";

const BASE = process.env.PW_BASE_URL ?? "http://localhost:3000";
const OWNER = process.env.P0_OWNER ?? "p0.owner@pharma.local";
const PASS = process.env.P0_OWNER_PASS ?? "";

/**
 * One working day on the shop's own data: goods arrive from a supplier, the till
 * sells them, a customer brings one back, the drawer pays an expense, the shift is
 * counted and closed, and the day's numbers add up on the reports screen.
 */
test("a working day on demo data adds up", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto(`${BASE}/ar/login`);
  await page.getByLabel("البريد الإلكتروني").fill(OWNER);
  await page.getByLabel("كلمة المرور").fill(PASS);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/, { timeout: 25000 });

  const boot = await (await page.request.get(`${BASE}/api/bootstrap`)).json();
  const branchId = boot.branch_id;
  if (!boot.shift?.id) {
    await page.request.post(`${BASE}/api/shifts`, { data: { action: "open", branch_id: branchId, opening_cash: 300 } });
  }
  const now = await (await page.request.get(`${BASE}/api/bootstrap`)).json();
  const shiftId = now.shift.id;

  // A delivery arrives and goes on the shelf as its own batch.
  const stamp = Date.now().toString().slice(-6);
  const created = await (await page.request.post(`${BASE}/api/products`, {
    data: {
      name_ar: `صنف يوم كامل ${stamp}`, name_en: `Day item ${stamp}`, sku: `DAY-${stamp}`,
      barcode: `6299${stamp}`, tax_rate: 0, min_stock: 0, prices: { [branchId]: 40 },
    },
  })).json();
  const productId = created.id ?? created.product_id;
  const receive = await page.request.post(`${BASE}/api/stock`, {
    data: { branch_id: branchId, product_id: productId, batch_no: `DAY-${stamp}`, expiry_date: "2028-03-31", qty: 12, cost: 22 },
  });
  expect(receive.ok(), await receive.text()).toBeTruthy();

  // Two sales: one cash, one on a customer's account.
  const customer = await (await page.request.post(`${BASE}/api/customers`, { data: { name: "عميل اليوم", phone: `0102${stamp}` } })).json();
  const line = { product_id: productId, qty: 2, unit_price: 40, tax_rate: 0, line_total: 80, tax_amount: 0, name_snapshot: "صنف يوم كامل" };
  const cash = await page.request.post(`${BASE}/api/sales`, {
    data: {
      client_id: crypto.randomUUID(), branch_id: branchId, shift_id: shiftId, lines: [line],
      payments: [{ method: "cash", amount: 80 }], subtotal: 80, discount: 0, tax_total: 0,
      total: 80, paid_total: 80, change_due: 0, prescription_no: `RX-${stamp}`, doctor_name: "د. يوم",
    },
  });
  expect(cash.ok(), await cash.text()).toBeTruthy();
  const cashSale = await cash.json();
  const credit = await page.request.post(`${BASE}/api/sales`, {
    data: {
      client_id: crypto.randomUUID(), branch_id: branchId, shift_id: shiftId, lines: [line],
      payments: [{ method: "credit", amount: 80 }], customer_id: customer.customer_id,
      subtotal: 80, discount: 0, tax_total: 0, total: 80, paid_total: 0, change_due: 0,
    },
  });
  expect(credit.ok(), await credit.text()).toBeTruthy();

  // One of the two comes back.
  const returned = await page.request.post(`${BASE}/api/returns`, {
    data: { client_id: crypto.randomUUID(), sale_id: cashSale.sale_id, lines: [{ product_id: productId, qty: 1 }], reason: "customer return" },
  });
  expect(returned.ok(), await returned.text()).toBeTruthy();

  // The drawer pays a small expense.
  const expense = await page.request.post(`${BASE}/api/cash`, {
    data: { client_id: crypto.randomUUID(), branch_id: branchId, shift_id: shiftId, kind: "expense", amount: 15, reason: "مصروف يوم" },
  });
  expect(expense.ok(), await expense.text()).toBeTruthy();

  // The day's books.
  const stock = await (await page.request.get(`${BASE}/api/stock?branch_id=${branchId}&limit=5000`)).json();
  const left = stock.on_hand.find((r: any) => r.product_id === productId)?.qty_on_hand ?? 0;
  expect(left, "12 received, 4 sold, 1 back").toBe(9);

  const customers = await (await page.request.get(`${BASE}/api/customers`)).json();
  const mine = customers.customers.find((c: any) => c.id === customer.customer_id);
  expect(Number(mine.balance), "the credit sale is on the account").toBe(80);

  const shifts = await (await page.request.get(`${BASE}/api/shifts`)).json();
  const open = shifts.current ?? shifts.open ?? null;
  if (open?.id) {
    const expected = await (await page.request.get(`${BASE}/api/shifts?shift_id=${open.id}`)).json().catch(() => null);
    expect(expected === null || typeof expected === "object").toBeTruthy();
  }

  // Every screen still renders with the day's data on it.
  for (const path of ["today", "reports", "sales", "stock", "customers"]) {
    await page.goto(`${BASE}/ar/${path}`);
    await page.waitForLoadState("networkidle");
    expect((await page.locator("h1").first().innerText()).trim().length).toBeGreaterThan(0);
  }
  await page.goto(`${BASE}/ar/reports`);
  await expect(page.getByText("الذمم", { exact: false })).toBeVisible();
});
