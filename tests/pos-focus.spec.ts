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

/* Selecting a product is a tap, not a scan. It must leave the search field exactly as the
   cashier left it and must not pull the caret (and the phone keyboard) into it. */
test("tapping a product card selects it without touching the search field", async ({ page }) => {
  test.skip(!email || !password, "credentials not set");
  await login(page);
  await page.goto("/ar/pos");
  await page.getByTestId("pos-tab-all").click();

  const search = page.getByTestId("pos-search");
  await search.fill("ا");
  const typed = await search.inputValue();
  expect(typed.length).toBeGreaterThan(0);

  const card = page.locator('[data-testid^="pos-product-"]').first();
  await expect(card).toBeVisible();
  const sku = (await card.getAttribute("data-testid"))!.replace("pos-product-", "");
  await card.click();

  // the selection landed
  await expect(page.getByTestId(`pos-stock-${sku}`)).toBeVisible();
  await expect(page.getByTestId("pos-bar-count")).toHaveText("1");

  // and nothing else moved
  expect(await search.inputValue()).toBe(typed);
  await expect(search).not.toBeFocused();
  const active = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return el ? el.getAttribute("data-testid") ?? el.tagName : null;
  });
  expect(active).not.toBe("pos-search");
});

/* The scanner path still works: Enter in the search field adds the item, clears the field and
   puts the caret back, because that is where the next scan has to land. */
test("Enter in the search field still clears and refocuses for the next scan", async ({ page }) => {
  test.skip(!email || !password, "credentials not set");
  await login(page);
  await page.goto("/ar/pos");
  await page.getByTestId("pos-tab-all").click();

  const search = page.getByTestId("pos-search");
  const name = await page.locator('[data-testid^="pos-product-"]').first().locator("span.line-clamp-2").innerText();
  await search.fill(name.slice(0, 4));
  await search.press("Enter");
  await expect(search).toBeFocused();
  expect(await search.inputValue()).toBe("");
});
