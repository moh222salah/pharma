import { test, expect } from "@playwright/test";

const email = process.env.E2E_EMAIL!;
const password = process.env.E2E_PASSWORD!;

async function login(page: import("@playwright/test").Page) {
  await page.goto("/ar/login");
  await page.getByLabel("البريد الإلكتروني").fill(email);
  await page.getByLabel("كلمة المرور").fill(password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\\/ar\\/today/);
}

async function openSale(page: import("@playwright/test").Page) {
  await page.goto("/ar/pos");
  await page.getByTestId("pos-search").waitFor();
  await page.getByTestId("pos-search").fill("باراسيتامول");
  await page.getByTestId("pos-product-P-1001").click();
  await expect(page.getByTestId("pos-pay-open")).toBeEnabled();
  await page.getByTestId("pos-pay-open").click();
  await expect(page.getByTestId("pos-sale-ref")).toHaveText(/^[A-Z0-9]{2,8}-\\d{2,4}-A-\\d{8}-\\d{4,6}$/);
  return (await page.getByTestId("pos-sale-ref").innerText()).trim();
}

test("one receipt reference is allocated at cart start and remains stable across tabs, payment and print", async ({ page, context }) => {
  test.skip(!email || !password, "E2E_EMAIL / E2E_PASSWORD not set");

  await login(page);
  await page.goto("/ar/pos");
  await page.getByTestId("pos-search").waitFor();

  const openShiftButton = page.getByRole("button", { name: "فتح وردية" });
  if (await openShiftButton.isVisible().catch(() => false)) {
    await openShiftButton.click();
    await expect(page.getByText("وردية مفتوحة").first()).toBeVisible();
  }

  const secondTab = await context.newPage();
  const firstPromise = openSale(page);
  const secondPromise = openSale(secondTab);
  const [firstRef, secondRef] = await Promise.all([firstPromise, secondPromise]);

  expect(firstRef).not.toBe(secondRef);
  expect(firstRef).toMatch(/^[A-Z0-9]{2,8}-\\d{2,4}-A-\\d{8}-\\d{4,6}$/);
  expect(secondRef).toMatch(/^[A-Z0-9]{2,8}-\\d{2,4}-A-\\d{8}-\\d{4,6}$/);

  for (const method of ["card", "wallet", "instapay"]) {
    await page.getByTestId(`pos-pay-${method}`).click();
    await expect(page.getByTestId("pos-sale-ref")).toHaveText(firstRef);
  }

  await page.getByTestId("pos-complete").click();
  await expect(page.getByTestId("receipt")).toContainText(firstRef);

  // The offline browser-print path must use the same reference and embed a scannable QR.
  await context.setOffline(true);
  const popupPromise = page.waitForEvent("popup");
  await page.getByTestId("receipt-print").click();
  const popup = await popupPromise;
  await expect(popup.locator("body")).toContainText(firstRef);
  await expect(popup.locator("svg")).toHaveCount(1);

  await secondTab.close();
});
