import { expect, test } from "@playwright/test";

test("unknown addresses get the app's own 404, in the right language", async ({ page }) => {
  const res = await page.goto("/ar/no-such-screen");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "الصفحة غير موجودة" })).toBeVisible();
  await page.goto("/en/no-such-screen");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("a write sent from another site is refused, our own is not", async ({ request, baseURL }) => {
  const foreign = await request.post("/api/auth/login", { headers: { origin: "https://evil.example" }, data: {} });
  expect(foreign.status()).toBe(403);
  const own = await request.post("/api/auth/login", { headers: { origin: new URL(baseURL!).origin }, data: {} });
  expect(own.status()).not.toBe(403);
});
