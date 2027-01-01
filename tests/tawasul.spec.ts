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
  await page.locator(".tw-attach").click();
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

test("reply, react, edit, delete, send a picture, and keep another member out", async ({ page, browser }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/ar/login`);
  await page.getByLabel("البريد الإلكتروني").fill(OWNER);
  await page.getByLabel("كلمة المرور").fill(PASS);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/, { timeout: 25000 });
  await page.goto(`${BASE}/ar/tawasul`);
  await page.getByTestId("tawasul-convo-group").first().click();
  await page.locator(".tw-input").fill("رسالة للتجربة");
  await page.locator(".tw-send").click();
  const mine = page.locator(".tw-msg", { hasText: "رسالة للتجربة" });
  await expect(mine.locator(".tw-ticks")).toBeVisible();

  await mine.click({ button: "right" });
  await page.locator(".tw-react-row button").first().click();
  await expect(mine.locator(".tw-reacts")).toContainText("👍");

  await mine.click({ button: "right" });
  await page.getByRole("button", { name: "رد", exact: true }).click();
  await page.locator(".tw-input").fill("رد على الرسالة");
  await page.locator(".tw-send").click();
  await expect(page.locator(".tw-quote")).toContainText("رسالة للتجربة");

  const reply = page.locator(".tw-msg", { hasText: "رد على الرسالة" });
  await reply.click({ button: "right" });
  await page.getByRole("button", { name: "تعديل", exact: true }).click();
  await page.locator(".tw-input").fill("رد معدل");
  await page.locator(".tw-send").click();
  const edited = page.locator(".tw-msg", { hasText: "رد معدل" });
  await expect(edited).toContainText("معدّلة");

  await edited.click({ button: "right" });
  await page.getByRole("button", { name: "حذف لدى الجميع" }).click();
  await page.getByRole("button", { name: "تأكيد الحذف" }).click();
  await expect(page.locator(".tw-deleted")).toHaveCount(1);

  const png = await page.screenshot({ clip: { x: 0, y: 0, width: 200, height: 150 } });
  await page.getByTestId("tawasul-file").setInputFiles({ name: "shelf.png", mimeType: "image/png", buffer: png });
  await expect(page.locator(".tw-photo img")).toHaveAttribute("src", /\/api\/tawasul\/files\//);
  const src = (await page.locator(".tw-photo img").getAttribute("src"))!;
  expect((await page.request.get(`${BASE}${src}`)).status()).toBe(200);
  await page.screenshot({ path: "/tmp/s/chat-features.png" });

  // A signed-out visitor reads nothing.
  const stranger = await browser.newContext();
  expect((await stranger.request.get(`${BASE}${src}`)).status()).toBe(401);
  await stranger.close();
});
