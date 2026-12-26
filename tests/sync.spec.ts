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

test.describe("sync protocol", () => {
  test("a resent op that was refused stays refused, never a duplicate", async ({ page }) => {
    await owner(page);
    const device = "spec-device-" + Date.now();
    const opId = crypto.randomUUID();
    const op = { op_id: opId, seq: 1, type: "noop", occurred_at: new Date().toISOString(), payload: {} };
    const first = await page.request.post(`${BASE}/api/sync/push`, { data: { device_id: device, ops: [op] } });
    expect(first.ok()).toBeTruthy();
    const second = await page.request.post(`${BASE}/api/sync/push`, { data: { device_id: device, ops: [op] } });
    const body = await second.json();
    expect(body.results[0].status).toBe("exception");
    expect(body.results[0].code).toBe("unknown_type");
  });

  test("a business refusal comes back with its reason, never as retry", async ({ page }) => {
    await owner(page);
    const boot = await (await page.request.get(`${BASE}/api/bootstrap`)).json();
    const op = { op_id: crypto.randomUUID(), seq: Date.now(), type: "sale",
      payload: { client_id: crypto.randomUUID(), branch_id: boot.branch_id, lines: [{ product_id: boot.products[0].id, qty: 1 }] } };
    const res = await page.request.post(`${BASE}/api/sync/push`, { data: { device_id: "spec-refusal-" + Date.now(), ops: [op] } });
    const body = await res.json();
    expect(body.results[0]).toMatchObject({ status: "exception", code: "no_open_shift" });
  });

  test("the same op pushed twice at once is never called a sequence clash", async ({ page }) => {
    await owner(page);
    for (let round = 0; round < 5; round++) {
      const device = `spec-race-${Date.now()}-${round}`;
      const data = { device_id: device, ops: [{ op_id: crypto.randomUUID(), seq: 1, type: "noop", payload: {} }] };
      const both = await Promise.all([0, 1].map(() => page.request.post(`${BASE}/api/sync/push`, { data })));
      for (const res of both) expect((await res.json()).results[0].code).not.toBe("seq_taken");
    }
  });

  test("a new op reusing a sequence number is refused, not applied", async ({ page }) => {
    await owner(page);
    const device = "spec-device-" + Date.now() + "-b";
    await page.request.post(`${BASE}/api/sync/push`, {
      data: { device_id: device, ops: [{ op_id: crypto.randomUUID(), seq: 7, type: "noop", payload: {} }] },
    });
    const res = await page.request.post(`${BASE}/api/sync/push`, {
      data: { device_id: device, ops: [{ op_id: crypto.randomUUID(), seq: 7, type: "noop", payload: {} }] },
    });
    const body = await res.json();
    expect(body.results[0].status).toBe("exception");
    expect(body.results[0].code).toBe("seq_taken");
  });

  test("a capped batch list never changes the stock totals", async ({ page }) => {
    await owner(page);
    const full = await (await page.request.get(`${BASE}/api/stock`)).json();
    const capped = await (await page.request.get(`${BASE}/api/stock?limit=1`)).json();
    expect(capped.batches.length).toBeLessThanOrEqual(1);
    const key = (rows: any[]) => rows.map((r) => `${r.product_id}:${r.qty_on_hand}`).sort().join("|");
    expect(key(capped.on_hand)).toBe(key(full.on_hand));
  });

  test("pull returns the branch catalogue with a cursor", async ({ page }) => {
    await owner(page);
    const res = await page.request.get(`${BASE}/api/sync/pull`);
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(Array.isArray(body.products)).toBeTruthy();
    expect(typeof body.cursor).toBe("string");
  });
});
