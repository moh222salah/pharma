import { expect, test } from "@playwright/test";

const BASE = process.env.PW_BASE_URL ?? "http://localhost:3000";
const OWNER = process.env.P0_OWNER ?? "qa.owner@pharma.local";
const PASS = process.env.P0_OWNER_PASS ?? "";

test("a group is created, an instruction is sent, and a resend posts once", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/ar/login`);
  await page.getByLabel("البريد الإلكتروني").fill(OWNER);
  await page.getByLabel("كلمة المرور").fill(PASS);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/, { timeout: 25000 });
  await page.goto(`${BASE}/ar/tawasul`);
  await page.locator(".tw-new").click();
  await page.getByTestId("tawasul-new-group").click();
  await page.locator(".tw-field").first().fill("فريق الفروع");
  await page.locator(".tw-person").nth(0).click();
  await page.locator(".tw-person").nth(1).click();
  await page.locator(".tw-primary").click();
  await page.getByTestId("tawasul-notice").click();
  await page.locator(".tw-input").fill("جرد الأرفف الليلة");
  await page.locator(".tw-send").click();
  await expect(page.locator(".tw-msg-notice")).toHaveCount(1);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "/tmp/s/chat-thread.png" });

  const list = await (await page.request.get(`${BASE}/api/tawasul/conversations`)).json();
  const data = { conversation_id: list.conversations[0].id, body: "once", client_id: crypto.randomUUID() };
  const a = await (await page.request.post(`${BASE}/api/tawasul/messages`, { data })).json();
  const b = await (await page.request.post(`${BASE}/api/tawasul/messages`, { data })).json();
  expect(b.message.id).toBe(a.message.id);
});
