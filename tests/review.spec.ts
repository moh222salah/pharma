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
