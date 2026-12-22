import { expect, test } from "@playwright/test";

const BASE = process.env.PW_BASE_URL ?? "http://localhost:3000";
const OWNER = process.env.P0_OWNER ?? "p0.owner@pharma.local";
const PASS = process.env.P0_OWNER_PASS ?? "";

async function owner(page: any) {
  await page.goto(`${BASE}/ar/login`);
  await page.getByLabel("البريد الإلكتروني").fill(OWNER);
  await page.getByLabel("كلمة المرور").fill(PASS);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/, { timeout: 25000 });
}

test.describe("sync protocol", () => {
  test("same op twice applies once and reports duplicate", async ({ page }) => {
    await owner(page);
    const device = "spec-device-" + Date.now();
    const opId = crypto.randomUUID();
    const op = { op_id: opId, seq: 1, type: "noop", occurred_at: new Date().toISOString(), payload: {} };
    const first = await page.request.post(`${BASE}/api/sync/push`, { data: { device_id: device, ops: [op] } });
    expect(first.ok()).toBeTruthy();
    const second = await page.request.post(`${BASE}/api/sync/push`, { data: { device_id: device, ops: [op] } });
    const body = await second.json();
    expect(body.results[0].status).toBe("duplicate");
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
