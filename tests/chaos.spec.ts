import { expect, test } from "@playwright/test";

const BASE = process.env.PW_BASE_URL ?? "http://localhost:3000";
// The suite runs against the test branch by default, so a run can never land in the shop.
const OWNER = process.env.P0_OWNER ?? "qa.owner@pharma.local";
const PASS = process.env.P0_OWNER_PASS ?? "";

test.setTimeout(240_000);

type Seed = { branchId: string; shiftId: string | null; productId: string; batchId: string; sku: string };

async function owner(page: any) {
  await page.goto(`${BASE}/ar/login`);
  await page.getByLabel("البريد الإلكتروني").fill(OWNER);
  await page.getByLabel("كلمة المرور").fill(PASS);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/, { timeout: 25000 });
}

/** A product with one batch holding exactly `qty` units, so the shelf can be emptied on purpose. */
async function seedItem(page: any, qty: number, tag: string): Promise<Seed> {
  let boot = await (await page.request.get(`${BASE}/api/bootstrap`)).json();
  if (!boot.shift?.id) {
    await page.request.post(`${BASE}/api/shifts`, { data: { action: "open", branch_id: boot.branch_id, opening_cash: 100 } });
    boot = await (await page.request.get(`${BASE}/api/bootstrap`)).json();
  }
  const stamp = Date.now().toString().slice(-7);
  const sku = `CHAOS-${tag}-${stamp}`;
  const madeProduct = await (await page.request.post(`${BASE}/api/products`, {
    data: {
      name_ar: `صنف اختبار التزامن ${tag}`, name_en: `Concurrency item ${tag}`, sku,
      tax_rate: 0, min_stock: 0, prices: { [boot.branch_id]: 25 },
    },
  })).json();
  const productId = madeProduct.id ?? madeProduct.product?.id;
  const stock = await (await page.request.post(`${BASE}/api/stock`, {
    data: {
      branch_id: boot.branch_id, product_id: productId, batch_no: `CH-${stamp}-${tag}`,
      expiry_date: "2028-12-31", qty, cost: 10,
    },
  })).json();
  const batchId = stock.batch_id ?? stock.batch?.id ?? stock.id;
  const seed = { branchId: boot.branch_id, shiftId: boot.shift?.id ?? null, productId, batchId, sku };
  createdSeeds.push(seed);
  return seed;
}


/** Test items must not linger on the owner's screens or in his open task list. */
async function retire(page: any, seed: Seed) {
  const conflicts = await (await page.request.get(`${BASE}/api/conflicts`)).json();
  for (const c of conflicts.open) {
    if (c.detail?.product_id === seed.productId) {
      await page.request.post(`${BASE}/api/conflicts`, { data: { id: c.id, note: "اختبار آلي" } });
    }
  }
  await page.request.patch(`${BASE}/api/products`, { data: { id: seed.productId, active: false } });
}

function salePayload(seed: Seed, clientId: string, qty = 1, price = 25, fetchedAt?: string) {
  return {
    client_id: clientId,
    branch_id: seed.branchId,
    shift_id: seed.shiftId ?? undefined,
    catalog_fetched_at: fetchedAt ?? new Date(Date.now() + 60_000).toISOString(),
    lines: [{
      product_id: seed.productId, batch_id: seed.batchId, name_snapshot: "chaos",
      qty, unit_price: price, tax_rate: 0, line_total: price * qty, tax_amount: 0,
    }],
    payments: [{ method: "cash", amount: price * qty }],
    subtotal: price * qty, discount: 0, tax_total: 0, total: price * qty,
    paid_total: price * qty, change_due: 0,
  };
}

// A failed assertion must not leave a test item on the owner's screens: whatever a test created
// is retired, and any conflict it opened is closed, even when the test fails.
const createdSeeds: Seed[] = [];

test.describe("phase 4: multi-branch and hard sync", () => {
  test.afterEach(async ({ page }) => {
    for (const seed of createdSeeds) {
      try { await retire(page, seed); } catch { /* the run is already failing */ }
    }
    createdSeeds.length = 0;
  });

  test("a flapping network loses no sale and duplicates none", async ({ page }) => {
    await owner(page);
    const seed = await seedItem(page, 20, "flap");
    const device = `chaos-flap-${Date.now()}`;
    const clientIds = Array.from({ length: 5 }, () => crypto.randomUUID());

    // The device captures five sales, then the network dies mid-push: the ack never arrives,
    // so the device sends the same batch again on the next tick.
    const batch = { device_id: device, ops: clientIds.map((id, i) => ({ op_id: crypto.randomUUID(), seq: i + 1, type: "sale", payload: salePayload(seed, id) })) };
    const first = await (await page.request.post(`${BASE}/api/sync/push`, { data: batch })).json();
    expect(first.results.filter((r: any) => r.status === "applied").length).toBe(5);
    const second = await (await page.request.post(`${BASE}/api/sync/push`, { data: batch })).json();
    expect(second.results.every((r: any) => r.status === "duplicate"), "the resend is recognised as the same work").toBeTruthy();

    const sales = await (await page.request.get(`${BASE}/api/sales?limit=300`)).json();
    for (const id of clientIds) {
      const matches = sales.sales.filter((s: any) => s.client_id === id);
      expect(matches.length, `sale ${id} stored exactly once`).toBe(1);
    }
    const stock = await (await page.request.get(`${BASE}/api/stock?branch_id=${seed.branchId}`)).json();
    const row = stock.on_hand.find((r: any) => r.product_id === seed.productId);
    expect(Number(row.qty_on_hand), "five units left the shelf").toBe(15);
  });

  test("two devices selling the last unit leave stock honest and a conflict as a task", async ({ page }) => {
    await owner(page);
    const seed = await seedItem(page, 1, "last");

    const a = await (await page.request.post(`${BASE}/api/sync/push`, {
      data: { device_id: `chaos-a-${Date.now()}`, ops: [{ op_id: crypto.randomUUID(), seq: 1, type: "sale", payload: salePayload(seed, crypto.randomUUID()) }] },
    })).json();
    expect(a.results[0].status).toBe("applied");

    // The second terminal sold the same unit while offline, from its own stale copy.
    const bClient = crypto.randomUUID();
    const b = await (await page.request.post(`${BASE}/api/sync/push`, {
      data: { device_id: `chaos-b-${Date.now()}`, ops: [{ op_id: crypto.randomUUID(), seq: 1, type: "sale", payload: { ...salePayload(seed, bClient), created_offline: true } }] },
    })).json();
    expect(["applied", "exception"]).toContain(b.results[0].status);

    const stock = await (await page.request.get(`${BASE}/api/stock?branch_id=${seed.branchId}`)).json();
    const row = stock.on_hand.find((r: any) => r.product_id === seed.productId);
    expect(Number(row.qty_on_hand), "the shelf never goes negative").toBeGreaterThanOrEqual(0);

    // Whatever the server decided, the shortfall is on someone's desk as a task.
    const conflicts = await (await page.request.get(`${BASE}/api/conflicts`)).json();
    const mine = conflicts.open.filter((c: any) => c.detail?.product_id === seed.productId);
    expect(mine.length, "the oversell is an open task").toBeGreaterThan(0);
    expect(mine[0].detail.shortfall ?? 1).toBeGreaterThan(0);

    // And the task can be closed with a decision, once.
    const closed = await page.request.post(`${BASE}/api/conflicts`, { data: { id: mine[0].id, note: "اتحولت وحدة من فرع تاني" } });
    expect(closed.ok()).toBeTruthy();
    const after = await (await page.request.get(`${BASE}/api/conflicts`)).json();
    expect(after.open.some((c: any) => c.id === mine[0].id), "the task is gone from the open list").toBeFalsy();
  });

  test("a price changed on the server while a device was offline is charged at the device price and raised as a task", async ({ page }) => {
    await owner(page);
    const seed = await seedItem(page, 10, "price");

    // The device's catalogue is a minute older than the price change that is about to happen.
    const staleFetchedAt = new Date(Date.now() - 60_000).toISOString();
    await page.request.patch(`${BASE}/api/products`, { data: { id: seed.productId, prices: { [seed.branchId]: 30 } } });

    const push = await (await page.request.post(`${BASE}/api/sync/push`, {
      data: {
        device_id: `chaos-price-${Date.now()}`,
        ops: [{ op_id: crypto.randomUUID(), seq: 1, type: "sale", payload: salePayload(seed, crypto.randomUUID(), 1, 25, staleFetchedAt) }],
      },
    })).json();
    expect(push.results[0].status, "the sale is not lost over a price difference").toBe("applied");

    const conflicts = await (await page.request.get(`${BASE}/api/conflicts`)).json();
    const price = conflicts.open.find((c: any) => c.kind === "price" && c.detail?.product_id === seed.productId);
    expect(price, "the price difference is an open task").toBeTruthy();
    expect(Number(price.detail.client_price)).toBe(25);
    expect(Number(price.detail.server_price)).toBe(30);
  });

  test("a device that dies mid-batch returns later and its work still lands once", async ({ page }) => {
    await owner(page);
    const seed = await seedItem(page, 10, "dead");
    const device = `chaos-dead-${Date.now()}`;
    const early = crypto.randomUUID();

    // Two ops make it; then the terminal loses power with three more queued.
    await page.request.post(`${BASE}/api/sync/push`, {
      data: { device_id: device, ops: [{ op_id: crypto.randomUUID(), seq: 1, type: "sale", payload: salePayload(seed, early) }] },
    });
    // Meanwhile another terminal keeps selling.
    await page.request.post(`${BASE}/api/sync/push`, {
      data: { device_id: `chaos-other-${Date.now()}`, ops: [{ op_id: crypto.randomUUID(), seq: 1, type: "sale", payload: salePayload(seed, crypto.randomUUID()) }] },
    });

    // The dead device comes back and sends the rest, in order.
    const rest = [2, 3, 4].map((seq) => ({ op_id: crypto.randomUUID(), seq, type: "sale", payload: salePayload(seed, crypto.randomUUID()) }));
    const back = await (await page.request.post(`${BASE}/api/sync/push`, { data: { device_id: device, ops: rest } })).json();
    expect(back.results.filter((r: any) => r.status === "applied").length, "the queued work lands").toBe(3);

    // Sending the whole batch again changes nothing.
    const again = await (await page.request.post(`${BASE}/api/sync/push`, { data: { device_id: device, ops: rest } })).json();
    expect(again.results.every((r: any) => r.status === "duplicate")).toBeTruthy();

    const sales = await (await page.request.get(`${BASE}/api/sales?limit=300`)).json();
    const mine = sales.sales.filter((s: any) => s.client_id === early);
    expect(mine.length, "the sale that made it before the power cut is there once").toBe(1);
  });


  test("three days offline while the catalogue changes: every sale lands once and each difference is a task", async ({ page }) => {
    await owner(page);
    const seed = await seedItem(page, 2, "days");
    const takenAt = new Date(Date.now() - 3 * 86_400_000).toISOString();
    const device = `chaos-days-${Date.now()}`;

    // Meanwhile the office changes the price and retires the item.
    const changed = await page.request.patch(`${BASE}/api/products`, {
      data: { id: seed.productId, active: false, prices: { [seed.branchId]: 40 } },
    });
    expect(changed.ok(), await changed.text()).toBeTruthy();

    const ids = Array.from({ length: 3 }, () => crypto.randomUUID());
    const batch = {
      device_id: device,
      ops: ids.map((id, i) => ({
        op_id: crypto.randomUUID(), seq: i + 1, type: "sale", occurred_at: takenAt,
        payload: { ...salePayload(seed, id, 1, 25, takenAt), created_offline: true, created_at: takenAt },
      })),
    };
    const first = await (await page.request.post(`${BASE}/api/sync/push`, { data: batch })).json();
    expect(first.results.map((r: any) => r.status)).toEqual(["applied", "applied", "applied"]);
    const second = await (await page.request.post(`${BASE}/api/sync/push`, { data: batch })).json();
    expect(second.results.every((r: any) => r.status === "duplicate")).toBeTruthy();

    const sales = await (await page.request.get(`${BASE}/api/sales?limit=300`)).json();
    for (const id of ids) {
      const mine = sales.sales.filter((s: any) => s.client_id === id);
      expect(mine.length).toBe(1);
      expect(Number(mine[0].total), "the customer paid the price on the device").toBe(25);
    }
    const stock = await (await page.request.get(`${BASE}/api/stock?branch_id=${seed.branchId}`)).json();
    const row = stock.on_hand.find((r: any) => r.product_id === seed.productId);
    expect(Number(row?.qty_on_hand ?? 0), "three sold out of two: the shelf stops at zero").toBe(0);
    const conflicts = await (await page.request.get(`${BASE}/api/conflicts`)).json();
    expect(conflicts.open.filter((c: any) => c.detail?.product_id === seed.productId).length).toBeGreaterThan(0);
  });

  test("a retired item never surfaces in availability or in the low-stock list", async ({ page }) => {
    await owner(page);
    const seed = await seedItem(page, 3, "retired");
    await page.request.patch(`${BASE}/api/products`, { data: { id: seed.productId, active: false } });

    const search = await (await page.request.get(`${BASE}/api/availability?q=${encodeURIComponent(seed.sku)}`)).json();
    expect(search.items.some((i: any) => i.id === seed.productId), "the retired item is not offered").toBeFalsy();

    const byProduct = await (await page.request.get(`${BASE}/api/availability?product_id=${seed.productId}`)).json();
    const total = (byProduct.branches ?? []).reduce((s: number, b: any) => s + Number(b.available ?? 0), 0);
    expect(total, "a retired item has nothing sellable on any branch").toBe(0);
  });

  test("availability splits an item across branches and counts only what can be sold", async ({ page }) => {
    await owner(page);
    const seed = await seedItem(page, 6, "avail");
    // An expired batch at the same branch must not be offered to a customer.
    await page.request.post(`${BASE}/api/stock`, {
      data: { branch_id: seed.branchId, product_id: seed.productId, batch_no: `CH-EXP-${Date.now()}`, expiry_date: "2024-01-31", qty: 4, cost: 10 },
    });

    const byProduct = await (await page.request.get(`${BASE}/api/availability?product_id=${seed.productId}`)).json();
    const here = byProduct.branches.find((b: any) => b.branch_id === seed.branchId);
    expect(here.available, "only the valid batch counts as available").toBe(6);
    expect(here.expired, "the expired batch is reported separately").toBe(4);
    expect(here.nearest_expiry).toBeTruthy();

    const search = await (await page.request.get(`${BASE}/api/availability?q=${encodeURIComponent(seed.sku)}`)).json();
    const found = search.items.find((i: any) => i.id === seed.productId);
    expect(found, "the item is found by its code").toBeTruthy();
    expect(found.total).toBe(6);
    const split = found.branches.filter((b: any) => b.available > 0);
    expect(split.reduce((s: number, b: any) => s + b.available, 0), "the branch split adds up to the total").toBe(6);
    expect(found.branches.some((b: any) => b.expired > 0), "the expired batch is on the branch line too").toBeTruthy();
  });
});
