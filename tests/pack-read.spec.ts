import { expect, test } from "@playwright/test";

const BASE = process.env.PW_BASE_URL ?? "http://localhost:3100";
const OWNER = process.env.P0_OWNER ?? "qa.owner@pharma.local";
const PASS = process.env.P0_OWNER_PASS ?? "";

test("a photo of the pack fills the add-item form from what the carton prints", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/ar/login`);
  await page.getByLabel("البريد الإلكتروني").fill(OWNER);
  await page.getByLabel("كلمة المرور").fill(PASS);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/, { timeout: 25000 });

  // A scanned code the catalogue does not know opens the form with the digits in it and nothing else.
  await page.goto(`${BASE}/ar/products?new=6224009387069`);
  await expect(page.getByTestId("pack-reader")).toBeVisible({ timeout: 20000 });
  await page.screenshot({ path: "/downloads/pack-empty.png", fullPage: false });

  await page.getByTestId("pack-photo-input").setInputFiles("/downloads/1001261326-0ce9b1da-72831391.jpg");
  await expect(page.getByTestId("pack-read")).toBeVisible({ timeout: 120000 });
  const read = await page.getByTestId("pack-read").innerText();
  console.log("PACK READ:\n" + read);
  await page.screenshot({ path: "/downloads/pack-read.png", fullPage: false });

  const nameAr = await page.locator("input.input").nth(0).inputValue();
  const nameEn = await page.locator("input.input").nth(1).inputValue();
  console.log("FORM name_ar=" + JSON.stringify(nameAr) + " name_en=" + JSON.stringify(nameEn));
});
