import { test, expect, type APIRequestContext } from "@playwright/test";

/** Scope rules tightened in the review pass. Local database only. */
const who = { owner: [process.env.P0_OWNER!, process.env.P0_OWNER_PASS!], cashier: [process.env.P0_CASHIER!, process.env.P0_CASHIER_PASS!] };

async function signedIn(playwright: any, baseURL: string, [email, password]: string[]): Promise<APIRequestContext> {
  const ctx = await playwright.request.newContext({ baseURL });
  expect((await ctx.post("/api/auth/login", { data: { email, password } })).ok()).toBeTruthy();
  return ctx;
}

test("a cashier lists only his own invoices and his branch's drawer", async ({ playwright, baseURL }) => {
  const owner = await signedIn(playwright, baseURL!, who.owner);
  const cashier = await signedIn(playwright, baseURL!, who.cashier);
  const all = await (await owner.get("/api/sales?limit=500")).json();
  const mine = await (await cashier.get("/api/sales?limit=500")).json();
  expect(mine.total).toBe(mine.sales.length);
  expect(new Set(mine.sales.map((s: any) => s.cashier)).size).toBeLessThanOrEqual(1);
  expect(mine.total).toBeLessThanOrEqual(all.total);
  expect((await cashier.get("/api/cash")).ok()).toBeTruthy();
});

test("the server does its own arithmetic, keeps change out of the drawer and drops no line", async ({ playwright, baseURL }) => {
  const owner = await signedIn(playwright, baseURL!, who.owner);
  const boot = await (await owner.get("/api/bootstrap")).json();
  let shift = boot.shift?.id;
  if (!shift) shift = (await (await owner.post("/api/shifts", { data: { action: "open", branch_id: boot.branch_id, opening_cash: 0 } })).json()).shift_id;
  const product = boot.products.find((p: any) => Number(p.price) > 0 && (!p.controlled || p.controlled === "none"));
  const price = Number(product.price);
  const sale = (over: object = {}, line: object = {}) => ({
    client_id: crypto.randomUUID(), branch_id: boot.branch_id, shift_id: shift, created_offline: true,
    lines: [{ product_id: product.id, qty: 1, unit_price: price, tax_rate: 0, line_total: price, tax_amount: 0, ...line }],
    subtotal: price, discount: 0, tax_total: 0, total: price, paid_total: price + 5, change_due: 5,
    payments: [{ method: "cash", amount: price + 5 }], ...over,
  });
  const refused = async (body: object) => (await (await owner.post("/api/sales", { data: body })).json()).error;
  expect(await refused(sale({ total: 0.5, payments: [{ method: "cash", amount: 0.5 }] }))).toBe("total_mismatch");
  expect(await refused(sale({ discount: price + 10, total: -10 }))).toBe("bad_discount");
  expect(await refused(sale({ payments: [{ method: "cash", amount: 0 }] }))).toBe("payment_short");
  expect(await refused(sale({}, { product_id: crypto.randomUUID() }))).toBe("product_not_found");

  const cash = async () => (await (await owner.get("/api/shifts")).json()).summary.cashSales;
  const before = await cash();
  expect((await owner.post("/api/sales", { data: sale() })).ok()).toBeTruthy();
  expect((await cash()) - before).toBeCloseTo(price, 2);
});

test("cash returned leaves the drawer, credit returned leaves the account", async ({ playwright, baseURL }) => {
  const owner = await signedIn(playwright, baseURL!, who.owner);
  const boot = await (await owner.get("/api/bootstrap")).json();
  let shift = boot.shift?.id;
  if (!shift) shift = (await (await owner.post("/api/shifts", { data: { action: "open", branch_id: boot.branch_id, opening_cash: 0 } })).json()).shift_id;
  const product = boot.products.find((p: any) => Number(p.price) > 0 && (!p.controlled || p.controlled === "none"));
  const price = Number(product.price);
  const sell = async (method: string, extra: object = {}) => {
    const res = await owner.post("/api/sales", { data: {
      client_id: crypto.randomUUID(), branch_id: boot.branch_id, shift_id: shift, created_offline: true,
      lines: [{ product_id: product.id, qty: 1, unit_price: price, tax_rate: 0, line_total: price, tax_amount: 0 }],
      subtotal: price, discount: 0, tax_total: 0, total: price, paid_total: price,
      payments: [{ method, amount: price }], ...extra,
    } });
    return (await res.json()).sale_id as string;
  };
  const giveBack = async (saleId: string) => expect((await owner.post("/api/returns", { data: {
    client_id: crypto.randomUUID(), sale_id: saleId, lines: [{ product_id: product.id, qty: 1 }],
  } })).ok()).toBeTruthy();
  const drawer = async () => (await (await owner.get("/api/shifts")).json()).summary.expectedCash;

  const start = await drawer();
  await giveBack(await sell("cash"));
  expect(await drawer()).toBeCloseTo(start, 2);
  await giveBack(await sell("card"));
  expect(await drawer()).toBeCloseTo(start, 2);

  const name = `Credit ${Date.now()}`;
  const customer = (await (await owner.post("/api/customers", { data: { name } })).json()).customer_id;
  const owed = async () => Number((await (await owner.get("/api/customers")).json()).customers.find((c: any) => c.id === customer).balance);
  const onAccount = await sell("credit", { customer_id: customer });
  expect(await owed()).toBeCloseTo(price, 2);
  await giveBack(onAccount);
  expect(await owed()).toBeCloseTo(0, 2);
  expect(await drawer()).toBeCloseTo(start, 2);
});
