import { expect, test } from "@playwright/test";

const EMAIL = process.env.E2E_EMAIL || process.env.P0_OWNER || "";
const PASSWORD = process.env.E2E_PASSWORD || process.env.P0_OWNER_PASS || "";

async function login(page: any) {
  await page.goto("/ar/login");
  await page.getByLabel("البريد الإلكتروني").fill(EMAIL);
  await page.getByLabel("كلمة المرور").fill(PASSWORD);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/(pos|today)/, { timeout: 25000 });
}

test.describe("global Tawasul iPhone launcher", () => {
  test.skip(!EMAIL || !PASSWORD, "authenticated E2E credentials are not configured");

  test("is visible on desktop and opens Tawasul", async ({ page }) => {
    await login(page);
    const launcher = page.getByTestId("tawasul-global-launcher");
    await expect(launcher).toBeVisible();
    await expect(launcher).toHaveAttribute("href", "/ar/tawasul");
    await expect(launcher.locator("svg")).toBeVisible();
    await launcher.click();
    await expect(page).toHaveURL(/\/ar\/tawasul$/);
    await expect(page.getByText("تواصل", { exact: true }).first()).toBeVisible();
  });

  test("stays anchored at the lower-left on a phone viewport", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page);
    const launcher = page.getByTestId("tawasul-global-launcher");
    await expect(launcher).toBeVisible();
    const box = await launcher.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeLessThan(24);
    expect(box!.y + box!.height).toBeLessThan(844);
    expect(box!.y + box!.height).toBeGreaterThan(680);
    await expect(launcher.locator("svg")).toBeVisible();
  });
});
