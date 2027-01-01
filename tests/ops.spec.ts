import { test, expect } from "@playwright/test";

const email = process.env.E2E_EMAIL!;
const password = process.env.E2E_PASSWORD!;

async function login(page: any) {
  await page.goto("/ar/login");
  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByLabel("كلمة المرور").fill(password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/);
}

test("transfer moves a batch between branches and lands on receipt", async ({ page }) => {
  test.skip(!email || !password, "credentials not set");
  await login(page);

  const boot = await (await page.request.get("/api/bootstrap")).json();
  const branches = await (await page.request.get("/api/branches")).json();
  const from = boot.branch_id;
  const to = branches.branches.find((b: any) => b.id !== from).id;
  const product = boot.products.find((p: any) => p.batches.some((b: any) => b.qty_on_hand >= 5));
  expect(product, "a product with stock").toBeTruthy();
  const batch = product.batches.find((b: any) => b.qty_on_hand >= 5);

  const send = await page.request.post("/api/transfers", {
    data: { from_branch: from, to_branch: to, lines: [{ batch_id: batch.id, qty: 2 }], notes: "verification" },
  });
  expect(send.ok()).toBeTruthy();
  const { id, number } = await send.json();

  const afterSend = await (await page.request.get(`/api/stock?branch_id=${from}`)).json();
  const source = afterSend.batches.find((b: any) => b.id === batch.id);
  expect(source.qty_on_hand).toBe(batch.qty_on_hand - 2);

  const detail = await (await page.request.get(`/api/transfers/${id}`)).json();
  expect(detail.transfer.status).toBe("sent");

  const receive = await page.request.post(`/api/transfers/${id}`, {
    data: { action: "receive", lines: detail.lines.map((l: any) => ({ line_id: l.id, qty: l.qty })) },
  });
  expect(receive.ok()).toBeTruthy();

  const dest = await (await page.request.get(`/api/stock?branch_id=${to}`)).json();
  const landed = dest.batches.find((b: any) => b.batch_no === batch.batch_no && b.product_id === product.id);
  expect(landed, "batch arrived at the destination branch").toBeTruthy();
  expect(landed.qty_on_hand).toBeGreaterThanOrEqual(2);

  await page.goto("/ar/transfers");
  await expect(page.getByText(number).filter({ visible: true }).first()).toBeVisible();
});

test("purchase order receives into a new batch with expiry", async ({ page }) => {
  test.skip(!email || !password, "credentials not set");
  await login(page);

  const boot = await (await page.request.get("/api/bootstrap")).json();
  const product = boot.products[0];
  const supplier = await (await page.request.post("/api/suppliers", { data: { name: `مورد تحقق ${Date.now()}` } })).json();

  const order = await page.request.post("/api/purchases", {
    data: {
      branch_id: boot.branch_id,
      supplier_id: supplier.id,
      invoice_no: "INV-VERIFY-1",
      lines: [{ product_id: product.id, qty_ordered: 5, cost: 9 }],
    },
  });
  expect(order.ok()).toBeTruthy();
  const { id, number } = await order.json();

  const detail = await (await page.request.get(`/api/purchases/${id}`)).json();
  const line = detail.lines[0];
  const batchNo = `VRF-${Date.now().toString().slice(-6)}`;

  const receive = await page.request.post(`/api/purchases/${id}`, {
    data: { lines: [{ line_id: line.id, qty: 5, batch_no: batchNo, expiry_date: "2028-01-31", cost: 9 }] },
  });
  expect(receive.ok()).toBeTruthy();

  const after = await (await page.request.get(`/api/purchases/${id}`)).json();
  expect(after.purchase.status).toBe("received");

  const stock = await (await page.request.get(`/api/stock?branch_id=${boot.branch_id}`)).json();
  const batch = stock.batches.find((b: any) => b.batch_no === batchNo);
  expect(batch, "received batch exists").toBeTruthy();
  expect(batch.qty_on_hand).toBe(5);
  expect(batch.expiry_date).toBe("2028-01-31");

  await page.goto("/ar/purchases");
  await expect(page.getByText(number).filter({ visible: true }).first()).toBeVisible();
});

test("receipt prints through an ESC/POS job and a reprint is logged", async ({ page }) => {
  test.skip(!email || !password, "credentials not set");
  await login(page);
  await page.goto("/ar/pos");
  await page.getByTestId("pos-search").waitFor();

  const openShift = page.getByRole("button", { name: "فتح وردية" });
  if (await openShift.isVisible().catch(() => false)) await openShift.click();

  await page.getByTestId("pos-product-P-1001").click();
  await page.locator('[data-testid="pos-float-cart"]:visible, [data-testid="pos-cart-bar"]:visible').first().click();
  await page.getByTestId("pos-pay-open").click();
  await page.getByTestId("pos-complete").click();
  await expect(page.getByTestId("receipt")).toBeVisible();
  // Other tests leave jobs in the queue: the one this click makes is the one not there before it.
  const queued = async () => (await (await page.request.get("/api/print/jobs?status=queued")).json()).jobs ?? [];
  const before = new Set((await queued()).map((j: any) => j.id));
  await page.getByRole("button", { name: /طباعة الإيصال/ }).click();

  let job: any = null;
  for (let i = 0; i < 15; i += 1) {
    job = (await queued()).find((j: any) => !before.has(j.id));
    if (job) break;
    await page.waitForTimeout(800);
  }
  expect(job, "a print job was queued").toBeTruthy();

  const full = await (await page.request.get(`/api/print/jobs?id=${job.id}`)).json();
  const bytes = Buffer.from(full.job.payload, "base64");
  expect(bytes[0]).toBe(0x1b);
  expect(bytes[1]).toBe(0x40);
  expect(bytes.includes(Buffer.from([0x1d, 0x76, 0x30, 0x00]))).toBe(true);
  expect(bytes.includes(Buffer.from([0x1d, 0x56, 0x42, 0x00]))).toBe(true);
  expect(bytes.length).toBeGreaterThan(500);

  const ack = await page.request.post(`/api/print/jobs/${job.id}`, { data: { action: "ack" } });
  expect(ack.ok()).toBeTruthy();

  const reprint = await page.request.post("/api/print/jobs", {
    data: {
      branch_id: job.branch_id, kind: "reprint", ref_type: job.ref_type, ref_id: job.ref_id,
      payload: full.job.payload, reason: "customer asked for a copy",
    },
  });
  expect(reprint.ok()).toBeTruthy();

  const list = await (await page.request.get("/api/print/jobs")).json();
  // The database keeps every reprint ever made, so this counts the ones for this receipt.
  const copies = list.jobs.filter((j: any) => j.kind === "reprint" && j.ref_id === job.ref_id);
  expect(copies.length).toBeGreaterThanOrEqual(1);
  expect(copies[copies.length - 1].reason).toBe("customer asked for a copy");

  await page.goto("/ar/audit");
  await expect(page.getByText("إعادة طباعة").filter({ visible: true }).first()).toBeVisible();
});
