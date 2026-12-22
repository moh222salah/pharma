import { test, expect } from "@playwright/test";

const email = process.env.E2E_EMAIL!;
const password = process.env.E2E_PASSWORD!;

test("offline shift open and close sync exactly once", async ({ page, context }) => {
  test.skip(!email || !password, "E2E_EMAIL / E2E_PASSWORD not set");

  await page.goto("/ar/login");
  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByLabel("كلمة المرور").fill(password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/);

  const beforeResponse = await page.request.get("/api/shifts");
  expect(beforeResponse.ok()).toBeTruthy();
  const before = await beforeResponse.json();
  test.skip(!!before.current, "The test user already has an open shift");

  await page.goto("/ar/pos");
  await page.getByTestId("pos-search").waitFor();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForTimeout(1200);
  await page.reload();
  await page.getByTestId("pos-search").waitFor();

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId("pos-search")).toBeVisible({ timeout: 30000 });

  await page.getByLabel("النقدية الافتتاحية").fill("150");
  await page.getByRole("button", { name: "فتح وردية" }).click();
  await expect(page.getByText("وردية مفتوحة").first()).toBeVisible();

  await page.locator("#shift-counted-cash").fill("150");
  await page.getByRole("button", { name: "إغلاق الوردية" }).click();
  await expect(page.getByRole("button", { name: "فتح وردية" })).toBeVisible();

  await context.setOffline(false);
  let closed: any = null;
  for (let i = 0; i < 30; i += 1) {
    const response = await page.request.get("/api/shifts");
    const data = await response.json();
    closed = (data.history ?? []).find((shift: any) =>
      shift.status === "closed" && new Date(shift.opened_at).getTime() > Date.now() - 5 * 60 * 1000
    );
    if (closed) break;
    await page.waitForTimeout(1000);
  }

  expect(closed, "offline shift should be created and closed on reconnect").toBeTruthy();
  expect(Number(closed.opening_cash)).toBe(150);
  expect(Number(closed.counted_cash)).toBe(150);
  expect(Number(closed.variance)).toBe(0);
});
