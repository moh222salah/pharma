import { expect, test } from "@playwright/test";

const BASE = process.env.PW_BASE_URL ?? "https://pharma-phi-three.vercel.app";
const OWNER = process.env.P0_OWNER ?? "p0.owner@pharma.local";
const PASS = process.env.P0_OWNER_PASS ?? "";

test.setTimeout(180_000);

async function owner(page: any) {
  await page.goto(`${BASE}/ar/login`);
  await page.getByLabel("البريد الإلكتروني").fill(OWNER);
  await page.getByLabel("كلمة المرور").fill(PASS);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/, { timeout: 25000 });
}

type Seed = { branchId: string; shiftId: string | null; productId: string; batchId: string; sku: string };

async function seedItem(page: any, tag: string): Promise<Seed> {
  const boot = await (await page.request.get(`${BASE}/api/bootstrap`)).json();
  if (!boot.shift?.id) {
    await page.request.post(`${BASE}/api/shifts`, { data: { action: "open", branch_id: boot.branch_id, opening_cash: 100 } });
  }
  const stamp = Date.now().toString().slice(-7);
  const sku = `INTG-${tag}-${stamp}`;
  const made = await (await page.request.post(`${BASE}/api/products`, {
    data: { name_ar: `صنف تكامل ${tag}`, name_en: `Integration item ${tag}`, sku, tax_rate: 14, min_stock: 0, prices: { [boot.branch_id]: 20 } },
  })).json();
  const stock = await (await page.request.post(`${BASE}/api/stock`, {
    data: { branch_id: boot.branch_id, product_id: made.id, batch_no: `INTG-${stamp}`, expiry_date: "2028-09-30", qty: 20, cost: 8 },
  })).json();
  return { branchId: boot.branch_id, shiftId: boot.shift?.id ?? null, productId: made.id, batchId: stock.batch_id ?? stock.id, sku };
}

async function sell(page: any, seed: Seed, price = 20) {
  const clientId = crypto.randomUUID();
  const res = await page.request.post(`${BASE}/api/sales`, {
    data: {
      client_id: clientId, branch_id: seed.branchId, shift_id: seed.shiftId ?? undefined,
      lines: [{ product_id: seed.productId, batch_id: seed.batchId, name_snapshot: "integration", qty: 1, unit_price: price, tax_rate: 14, line_total: price, tax_amount: 2.8 }],
      payments: [{ method: "cash", amount: price + 2.8 }],
      subtotal: price, discount: 0, tax_total: 2.8, total: price + 2.8, paid_total: price + 2.8, change_due: 0,
    },
  });
  expect(res.ok(), "the sale itself never depends on an adapter").toBeTruthy();
  const body = await res.json();
  // The queue is keyed by the sale, so the test tracks the sale id rather than the client id.
  return { clientId, saleId: body.sale_id ?? body.id };
}

async function mode(page: any, channel: string, value: string) {
  const res = await page.request.post(`${BASE}/api/integrations`, { data: { channel, action: "mode", mode: value } });
  expect(res.ok()).toBeTruthy();
  return res.json();
}

async function drain(page: any, channel: string) {
  const res = await page.request.post(`${BASE}/api/integrations`, { data: { channel, action: "drain" } });
  expect(res.ok()).toBeTruthy();
  return res.json();
}

test.describe("phase 5: integrations and compliance", () => {
  test("a sale and its print finish while both adapters are off, and the documents wait in order", async ({ page }) => {
    await owner(page);
    const seed = await seedItem(page, "off");
    await mode(page, "einvoice", "off");
    await mode(page, "tracking", "off");

    const before = await (await page.request.get(`${BASE}/api/integrations`)).json();
    const einvoiceBefore = before.channels.find((c: any) => c.channel === "einvoice");
    // Documents that have not reached the authority: never attempted, plus attempted and refused.
    const pendingBefore = einvoiceBefore.queued + einvoiceBefore.failed;

    await sell(page, seed);
    await sell(page, seed);

    // The receipt still prints: the print queue is fed by the sale, not by the authority.
    const saleId = (await (await page.request.get(`${BASE}/api/sales?limit=1`)).json()).sales[0].id;
    const print = await page.request.post(`${BASE}/api/print/jobs`, {
      data: { branch_id: seed.branchId, kind: "receipt", ref_type: "sale", ref_id: saleId, payload: "PHARMA RECEIPT" },
    });
    expect(print.ok(), "a print job is accepted with both adapters off").toBeTruthy();

    const after = await (await page.request.get(`${BASE}/api/integrations`)).json();
    const einvoice = after.channels.find((c: any) => c.channel === "einvoice");
    expect(einvoice.queued + einvoice.failed, "both invoices are still pending, not lost").toBe(pendingBefore + 2);
    expect(einvoice.mode).toBe("off");

    // Draining an adapter that is off sends nothing and says so.
    const off = await drain(page, "einvoice");
    expect(off.result.sent).toBe(0);
    expect(off.result.remaining).toBe(pendingBefore + 2);
  });

  test("turning the adapter on sends what queued, oldest first", async ({ page }) => {
    await owner(page);
    const seed = await seedItem(page, "order");
    await mode(page, "einvoice", "off");
    const first = (await sell(page, seed)).saleId;
    const second = (await sell(page, seed)).saleId;

    await mode(page, "einvoice", "sandbox");
    const run = await drain(page, "einvoice");
    expect(run.result.sent, "the queue was sent").toBeGreaterThan(0);

    const state = await (await page.request.get(`${BASE}/api/integrations`)).json();
    const rows = state.channels.find((c: any) => c.channel === "einvoice").latest;
    const mine = rows.filter((r: any) => r.ref_id === first || r.ref_id === second);
    expect(mine.length).toBe(2);
    expect(mine.every((r: any) => r.status === "sent")).toBeTruthy();
    // Queued in the order the sales happened: the earlier queue row carries the smaller serial.
    const byQueueOrder = [...mine].sort((a: any, b: any) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    expect(Number(byQueueOrder[0].serial_no)).toBeLessThan(Number(byQueueOrder[1].serial_no));
    expect(mine.every((r: any) => String(r.external_id).startsWith("SBX-")), "the sandbox reference is marked as sandbox").toBeTruthy();
  });

  test("a live adapter with no credentials fails honestly and leaves the document queued", async ({ page }) => {
    await owner(page);
    const seed = await seedItem(page, "live");
    await mode(page, "einvoice", "live");
    await sell(page, seed);
    const run = await drain(page, "einvoice");
    expect(run.result.failed, "the adapter refuses instead of pretending").toBeGreaterThan(0);

    const state = await (await page.request.get(`${BASE}/api/integrations`)).json();
    const channel = state.channels.find((c: any) => c.channel === "einvoice");
    // Attempted and refused is a failed document with a reason, never a waiting one.
    const row = channel.latest.find((r: any) => r.status === "failed" && r.last_error === "missing_config");
    expect(row, "the document is marked failed with the reason").toBeTruthy();
    expect(channel.failed, "the failed counter counts it").toBeGreaterThan(0);
    await mode(page, "einvoice", "off");
  });

  test("the two logs export as files with the sale, the batch and the tax on them", async ({ page }) => {
    await owner(page);
    const audit = await page.request.get(`${BASE}/api/export/audit`);
    expect(audit.ok()).toBeTruthy();
    expect(audit.headers()["content-type"]).toContain("text/csv");
    const auditText = await audit.text();
    expect(auditText.split("\n")[0]).toContain("action");
    expect(auditText).toContain("sale.create");

    const reg = await page.request.get(`${BASE}/api/export/regulatory`);
    expect(reg.ok()).toBeTruthy();
    const regText = await reg.text();
    const header = regText.split("\n")[0];
    for (const column of ["batch_no", "expiry_date", "tax_amount", "serial_no"]) {
      expect(header, `the regulatory file carries ${column}`).toContain(column);
    }
    expect(regText.split("\n").length, "it has rows").toBeGreaterThan(1);
  });
});
