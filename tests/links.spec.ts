import { expect, test } from "@playwright/test";

const BASE = process.env.PW_BASE_URL ?? "http://localhost:3000";
const OWNER = process.env.P0_OWNER ?? "qa.owner@pharma.local";
const PASS = process.env.P0_OWNER_PASS ?? "";

/**
 * No dead buttons or links: every internal link on every screen must land on a page,
 * and no control may be a placeholder (an empty href, a "#", or a javascript: URL).
 */
test("every link lands and no control is a placeholder", async ({ page }) => {
  await page.goto(`${BASE}/ar/login`);
  await page.getByLabel("البريد الإلكتروني").fill(OWNER);
  await page.getByLabel("كلمة المرور").fill(PASS);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/, { timeout: 25000 });

  const screens = ["today", "pos", "sales", "returns", "products", "stock", "customers", "labels", "shifts", "transfers", "purchases", "reports", "print", "users", "audit"];
  const bad: string[] = [];
  const seen = new Set<string>();

  for (const screen of screens) {
    await page.goto(`${BASE}/ar/${screen}`);
    await page.waitForLoadState("networkidle");
    const hrefs = await page.evaluate(() =>
      [...document.querySelectorAll("a[href]")].map((a) => ({
        href: a.getAttribute("href") ?? "",
        text: (a.textContent ?? "").trim().slice(0, 30),
      })),
    );
    for (const { href, text } of hrefs) {
      if (!href || href === "#" || href.startsWith("javascript:")) {
        bad.push(`${screen}: placeholder link "${text}" (${href || "empty"})`);
        continue;
      }
      if (!href.startsWith("/")) continue;
      const path = href.split("?")[0];
      if (seen.has(path)) continue;
      seen.add(path);
      const res = await page.request.get(`${BASE}${path}`);
      if (res.status() >= 400) bad.push(`${screen}: ${href} answered ${res.status()}`);
    }
  }
  expect(bad, bad.join(" | ")).toEqual([]);
  expect(seen.size, "the crawl actually found links").toBeGreaterThan(10);
});
