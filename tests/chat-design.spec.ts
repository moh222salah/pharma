import { expect, test } from "@playwright/test";

const BASE = process.env.PW_BASE_URL ?? "http://localhost:3100";

test("chat design: role marks, eight rows, and a thread that owns the screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/ar/login`);
  await page.getByLabel("البريد الإلكتروني").fill("qa.owner@pharma.local");
  await page.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS ?? "");
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/, { timeout: 25000 });
  await page.goto(`${BASE}/ar/tawasul`);
  await expect(page.getByTestId("tawasul-app")).toBeVisible({ timeout: 20000 });

  await expect(page.locator(".tw-convo").first()).toBeVisible({ timeout: 20000 });
  // Every row carries a role mark, not a letter on a coloured square.
  const marks = await page.locator(".tw-avatar[class*='tw-role-']").count();
  const roles = await page.locator(".tw-avatar").evaluateAll((els) => els.map((e) => (e.className.match(/tw-role-\w+/) ?? [""])[0]));
  const row = await page.locator(".tw-convo").first().boundingBox();
  const list = await page.locator(".tw-convos").boundingBox();
  const capacity = Math.floor((list?.height ?? 0) / (row?.height ?? 1));
  console.log("MARKS=" + marks + " ROLES=" + roles.join("|") + " row=" + JSON.stringify(row) + " capacity=" + capacity);
  await page.screenshot({ path: "/downloads/chat-design-list.png" });
  expect(marks).toBeGreaterThan(0);
  expect(capacity).toBeGreaterThanOrEqual(8);

  await page.locator(".tw-convo").first().click();
  await expect(page.getByTestId("tawasul-messages")).toBeVisible();
  const head = await page.locator(".tw-thread-head").boundingBox();
  const msgs = await page.getByTestId("tawasul-messages").boundingBox();
  const app = await page.getByTestId("tawasul-app").boundingBox();
  const bubble = await page.locator(".tw-msg").first().boundingBox();
  console.log("THREAD head=" + JSON.stringify(head) + " msgs=" + JSON.stringify(msgs) + " app=" + JSON.stringify(app) + " bubbleW=" + (bubble?.width ?? 0) + " ratio=" + ((msgs?.height ?? 0) / 844).toFixed(2));
  await page.screenshot({ path: "/downloads/chat-design-thread.png" });
  expect((msgs?.height ?? 0) / 844).toBeGreaterThan(0.7);
  expect((bubble?.width ?? 0) / 390).toBeLessThanOrEqual(0.82);
});
