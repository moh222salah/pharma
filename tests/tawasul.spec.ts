import { expect, test } from "@playwright/test";

const BASE = process.env.PW_BASE_URL ?? "http://localhost:3000";
const OWNER = process.env.P0_OWNER ?? "qa.owner@pharma.local";
const PASS = process.env.P0_OWNER_PASS ?? "";

test("Tawasul creates a conversation, opens it, sends messages and deduplicates retries", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/ar/login`);
  await page.getByLabel("البريد الإلكتروني").fill(OWNER);
  await page.getByLabel("كلمة المرور").fill(PASS);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/, { timeout: 25000 });
  await page.goto(`${BASE}/ar/tawasul`);

  await expect(page.getByTestId("tawasul-app")).toBeVisible();
  await page.getByTestId("tawasul-add").click();
  await page.getByTestId("tawasul-new-group").click();
  await page.locator(".tw-field").first().fill("فريق الفروع");
  await page.locator(".tw-person").nth(0).click();
  await page.locator(".tw-person").nth(1).click();
  await page.locator(".tw-primary").click();

  // Creating a conversation must open its thread, not just add an item to the list.
  await expect(page.getByTestId("tawasul-messages")).toBeVisible();
  await expect(page.getByTestId("tawasul-reply-bar")).toHaveCount(0);

  const firstText = "رسالة اختبار الشات " + Date.now();
  await page.locator(".tw-input").fill(firstText);
  await page.getByRole("button", { name: "إرسال" }).click().catch(async () => {
    await page.locator(".tw-send").click();
  });
  await expect(page.getByTestId("tawasul-messages")).toContainText(firstText);

  // Announcement is an explicit composer mode; open the plus menu before selecting it.
  await page.getByTestId("tawasul-plus").click();
  await page.getByTestId("tawasul-notice").click();
  const announcement = "تنبيه تشغيل " + Date.now();
  await page.locator(".tw-input").fill(announcement);
  await page.locator(".tw-send").click();
  await expect(page.getByTestId("tawasul-messages")).toContainText(announcement);
  await expect(page.locator(".tw-msg-notice")).toHaveCount(1);

  const listResponse = await page.request.get(`${BASE}/api/tawasul/conversations`);
  expect(listResponse.ok()).toBeTruthy();
  const list = await listResponse.json();
  expect(list.conversations?.length).toBeGreaterThan(0);
  const conversationId = list.conversations[0].id;

  const messageResponse = await page.request.get(
    `${BASE}/api/tawasul/messages?conversation=${encodeURIComponent(conversationId)}`,
  );
  expect(messageResponse.ok()).toBeTruthy();
  const thread = await messageResponse.json();
  expect(thread.messages?.length).toBeGreaterThan(0);
  expect(thread.messages.some((m: { body: string }) => m.body === announcement)).toBeTruthy();

  const data = { conversation_id: conversationId, body: "once", client_id: crypto.randomUUID() };
  const a = await (await page.request.post(`${BASE}/api/tawasul/messages`, { data })).json();
  const b = await (await page.request.post(`${BASE}/api/tawasul/messages`, { data })).json();
  expect(b.message.id).toBe(a.message.id);
});
