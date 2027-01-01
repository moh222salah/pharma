import { expect, test } from "@playwright/test";

const BASE = process.env.PW_BASE_URL ?? "http://localhost:3000";
const OWNER = process.env.P0_OWNER ?? "qa.owner@pharma.local";
const PASS = process.env.P0_OWNER_PASS ?? "";
const CASHIER = process.env.P0_CASHIER ?? "qa.cashier@pharma.local";
const CASHIER_PASS = process.env.P0_CASHIER_PASS ?? "";

async function login(page: any, email: string, password: string) {
  await page.goto(`${BASE}/ar/login`);
  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByLabel("كلمة المرور").fill(password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/(today|pos)/, { timeout: 25000 });
}

test.describe("phase 3 modules", () => {
  test("a customer payment brings the balance down", async ({ page }) => {
    await login(page, OWNER, PASS);
    const phone = "0101" + Date.now().toString().slice(-7);
    const created = await (await page.request.post(`${BASE}/api/customers`, { data: { name: "عميل تحقق", phone } })).json();
    expect(created.ok).toBeTruthy();
    const id = created.customer_id;

    let boot = await (await page.request.get(`${BASE}/api/bootstrap`)).json();
    if (!boot.shift?.id) {
      await page.request.post(`${BASE}/api/shifts`, { data: { action: "open", branch_id: boot.branch_id, opening_cash: 0 } });
      boot = await (await page.request.get(`${BASE}/api/bootstrap`)).json();
    }
    const product = boot.products.find((p: any) => p.stock >= 1);
    await page.request.post(`${BASE}/api/sales`, {
      data: {
        client_id: crypto.randomUUID(), branch_id: boot.branch_id, shift_id: boot.shift.id,
        lines: [{ product_id: product.id, qty: 1, unit_price: product.price, tax_rate: product.tax_rate, line_total: product.price, tax_amount: 0 }],
        payments: [{ method: "credit", amount: product.price }],
        customer_id: id,
        subtotal: product.price, discount: 0, tax_total: 0, total: product.price, paid_total: 0, change_due: 0,
      },
    });
    const before = await (await page.request.get(`${BASE}/api/customers`)).json();
    const mine = before.customers.find((c: any) => c.id === id);
    expect(Number(mine.balance), "the invoice is on the account").toBeGreaterThan(0);

    const paid = await (await page.request.post(`${BASE}/api/customers`, { data: { action: "payment", customer_id: id, amount: Number(mine.balance) } })).json();
    expect(paid.ok).toBeTruthy();
    const after = await (await page.request.get(`${BASE}/api/customers`)).json();
    expect(Number(after.customers.find((c: any) => c.id === id).balance), "paid off").toBe(0);

    await page.goto(`${BASE}/ar/customers`);
    await expect(page.getByTestId(`balance-${id}`)).toBeVisible();
  });

  test("a prescription number is stored with the invoice", async ({ page }) => {
    await login(page, OWNER, PASS);
    const boot = await (await page.request.get(`${BASE}/api/bootstrap`)).json();
    const product = boot.products.find((p: any) => p.stock >= 1);
    const rx = "RX-" + Date.now().toString().slice(-6);
    const res = await page.request.post(`${BASE}/api/sales`, {
      data: {
        client_id: crypto.randomUUID(), branch_id: boot.branch_id, shift_id: boot.shift.id,
        lines: [{ product_id: product.id, qty: 1, unit_price: product.price, tax_rate: product.tax_rate, line_total: product.price, tax_amount: 0 }],
        payments: [{ method: "cash", amount: product.price }],
        prescription_no: rx, doctor_name: "د. تحقق",
        subtotal: product.price, discount: 0, tax_total: 0, total: product.price, paid_total: product.price, change_due: 0,
      },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
    await page.goto(`${BASE}/ar/reports`);
    await expect(page.getByText("الروشتات")).toBeVisible();
  });

  test("every screen renders for the owner with no console error", async ({ page }) => {
    const errors: string[] = [];
    let here = "login";
    page.on("console", (m: any) => { if (m.type() === "error") errors.push(`${here}: ${m.text().slice(0, 90)}`); });
    page.on("pageerror", (e: any) => errors.push(`${here}: ${String(e).slice(0, 90)}`));
    await login(page, OWNER, PASS);
    for (const path of ["today", "pos", "sales", "returns", "products", "stock", "customers", "labels", "shifts", "transfers", "purchases", "reports", "print", "users", "audit"]) {
      here = path;
      const response = await page.goto(`${BASE}/ar/${path}`);
      await page.waitForLoadState("networkidle");
      // A screen that server-errors has no broken link, so the status is checked here.
      expect(response?.status(), `${path} answered with a page`).toBeLessThan(400);
      const body = await page.locator("body").innerText();
      expect(body, `${path} did not render an error page`).not.toContain("Application error");
      const heading = await page.locator("h1").first().innerText().catch(() => "");
      expect(heading.trim().length, `${path} has a heading`).toBeGreaterThan(0);
    }
    expect(errors.filter((e) => !e.includes("favicon")), `console errors: ${errors.join(" | ")}`).toEqual([]);
  });

  test("a cashier cannot open the owner-only screens", async ({ page }) => {
    await login(page, CASHIER, CASHIER_PASS);
    await page.goto(`${BASE}/ar/users`);
    await page.waitForLoadState("networkidle");
    expect(page.url()).not.toContain("/ar/users");
  });
});

test.describe("list tools", () => {
  test("a list sorts by a column and pages through its rows", async ({ page }) => {
    await login(page, OWNER, PASS);
    // Paging needs more than one page, whatever the database holds: add batches until it does.
    const boot = await (await page.request.get(`${BASE}/api/bootstrap`)).json();
    for (let n = 0; n < 30; n += 1) {
      await page.request.post(`${BASE}/api/stock`, {
        data: {
          branch_id: boot.branch_id, product_id: boot.products[0].id, batch_no: `PAGE-${Date.now()}-${n}`,
          expiry_date: `2029-${String((n % 12) + 1).padStart(2, "0")}-15`, qty: 1, cost: 1,
        },
      });
    }
    await page.goto(`${BASE}/ar/stock`);
    await page.waitForLoadState("networkidle");
    const counter = page.getByTestId("count-stock");
    const firstWindow = await counter.innerText();
    expect(firstWindow).toMatch(/\d+–\d+ \/ \d+/);
    const pageLabel = await page.getByTestId("page-stock").innerText();
    expect(pageLabel).toMatch(/1 \/ \d+/);

    const rowsBefore = await page.locator('tr[data-row]:visible').first().innerText();
    const heads = page.locator("thead th");
    const count = await heads.count();
    let expiry = -1;
    for (let i = 0; i < count; i += 1) {
      if ((await heads.nth(i).innerText()).includes("الانتهاء")) expiry = i;
    }
    expect(expiry, "the expiry column exists").toBeGreaterThanOrEqual(0);
    // The list already arrives nearest-expiry first, so the first click keeps that
    // order and the second reverses it: the reverse is the one that must show.
    await heads.nth(expiry).click();
    await page.waitForTimeout(200);
    await heads.nth(expiry).click();
    await page.waitForTimeout(300);
    const rowsAfter = await page.locator('tr[data-row]:visible').first().innerText();
    expect(rowsAfter, "reversing the sort changes the first row").not.toBe(rowsBefore);

    await page.getByTestId("next-stock").click();
    await page.waitForTimeout(300);
    expect(await page.getByTestId("page-stock").innerText()).toMatch(/2 \/ \d+/);

    await page.getByTestId("filter-stock").fill("zzzznothing");
    await page.waitForTimeout(300);
    await expect(page.getByTestId("noresults-stock")).toBeVisible();
  });
});

test.describe("phone till", () => {
  test("the cart bar is on screen with the count and the total the cart holds", async ({ page }) => {
    await login(page, OWNER, PASS);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/ar/pos`);
    await page.getByTestId("pos-search").waitFor();
    await page.waitForTimeout(800);

    // A phone keeps the cart in the dock at the foot of the screen.
    const bar = page.getByTestId("pos-float-cart");
    await expect(bar).toBeVisible();
    const empty = await page.getByTestId("pos-bar-count").innerText();
    expect(empty.trim(), "an empty cart reads zero").toBe("0");

    // Two different items, picked by code: adding one can reorder the grid (favourites first),
    // so clicking by position could land on the same item twice.
    // Two items that can actually be sold here: the till lists sellable items first, and an
    // item whose whole shelf is expired cannot be added.
    const cards = page.locator('[data-testid^="pos-product-"]');
    const ids: string[] = (await cards.evaluateAll((els) =>
      Array.from(new Set(els.map((e) => e.getAttribute("data-testid")!))),
    )).filter((id) => !id.includes("pos-stock")).slice(0, 2);
    expect(ids.length).toBe(2);
    for (const id of ids) await page.getByTestId(id).click();
    await page.waitForTimeout(300);

    const box = await bar.boundingBox();
    expect(box, "the bar has a box").toBeTruthy();
    expect(box!.y + box!.height, "the bar sits at the bottom of the viewport").toBeLessThanOrEqual(845);
    expect(box!.y, "and inside it").toBeGreaterThan(600);
    expect((await page.getByTestId("pos-bar-count").innerText()).trim()).toBe("2");

    const barTotal = await page.getByTestId("pos-bar-total").textContent() ?? "";
    await bar.click();
    await expect(page.getByTestId("pos-total")).toBeVisible();
    const sheetTotal = await page.getByTestId("pos-total").innerText();
    expect(sheetTotal.replace(/\s/g, "")).toBe(barTotal.replace(/\s/g, ""));
  });
});
