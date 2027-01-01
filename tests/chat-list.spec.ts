import { expect, test } from "@playwright/test";

const BASE = process.env.PW_BASE_URL ?? "http://localhost:3100";

test("chat list: two measured rows at the top and a search that finds words inside messages", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/ar/login`);
  await page.getByLabel("البريد الإلكتروني").fill("qa.owner@pharma.local");
  await page.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS ?? "");
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/, { timeout: 25000 });
  await page.goto(`${BASE}/ar/tawasul`);
  await expect(page.getByTestId("tawasul-app")).toBeVisible({ timeout: 20000 });

  // No المحادثات title row, no pencil: the header and the filter row are the only two top rows.
  await expect(page.locator(".tw-list-head")).toHaveCount(0);
  await expect(page.getByTestId("tawasul-search-panel")).toHaveCount(0);
  const head = await page.locator(".tw-head").boundingBox();
  const filters = await page.locator(".tw-filters").boundingBox();
  const list = await page.locator(".tw-convos").boundingBox();
  console.log("GEOM head=" + JSON.stringify(head) + " filters=" + JSON.stringify(filters) + " list=" + JSON.stringify(list));
  const rows = await page.locator(".tw-convo").count();
  console.log("ROWS visible=" + rows);
  await page.screenshot({ path: "/downloads/chat-list-closed.png" });

  await page.getByTestId("tawasul-search-toggle").click();
  await expect(page.getByTestId("tawasul-search-panel")).toBeVisible();
  await page.getByTestId("tawasul-search-input").fill("اختبار");
  await page.waitForTimeout(1200);
  const hits = await page.locator(".tw-convo").count();
  const hitText = await page.getByTestId("tawasul-search-hits").innerText().catch(() => "");
  console.log("SEARCH hits=" + hits + " label=" + hitText);
  await page.screenshot({ path: "/downloads/chat-list-search.png" });
  expect(hits).toBeGreaterThan(0);
});
