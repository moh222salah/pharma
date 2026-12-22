import { expect, test } from "@playwright/test";

const BASE = process.env.PW_BASE_URL ?? "http://localhost:3000";
const OWNER = process.env.P0_OWNER ?? "p0.owner@pharma.local";
const PASS = process.env.P0_OWNER_PASS ?? "";

/**
 * Values that come out of the database are storage names, not words. Nothing on a
 * screen may show one, in either language.
 */
const RAW = [
  "cash", "card", "wallet", "credit", "expense", "deposit", "transfer_out", "transfer_in",
  "sale", "return", "receive", "count", "adjust", "receipt", "reprint",
  "completed", "partially_refunded", "refunded", "void", "open", "closed",
  "applied", "duplicate", "exception", "retry", "owner", "manager", "cashier",
  "sale.create", "sale.void", "return.create", "sync.push", "shift.open", "shift.close",
  "customer.payment", "customer.create", "print.reprint", "auth.login",
];

const SCREENS = ["today", "sales", "returns", "stock", "customers", "shifts", "reports", "print", "audit", "users"];

async function login(page: any, locale: string) {
  await page.goto(`${BASE}/${locale}/login`);
  await page.getByLabel(locale === "ar" ? "البريد الإلكتروني" : "Email").fill(OWNER);
  await page.getByLabel(locale === "ar" ? "كلمة المرور" : "Password").fill(PASS);
  await page.getByRole("button", { name: locale === "ar" ? "تسجيل الدخول" : "Sign in" }).click();
  await page.waitForURL(new RegExp(`/${locale}/today`), { timeout: 25000 });
}

test.describe("bilingual parity", () => {
  for (const locale of ["ar", "en"]) {
    test(`no screen shows a raw stored value (${locale})`, async ({ page }) => {
      await login(page, locale);
      const offenders: string[] = [];
      for (const screen of SCREENS) {
        await page.goto(`${BASE}/${locale}/${screen}`);
      await page.waitForLoadState("networkidle");
        const found = await page.evaluate((raw: string[]) => {
          const texts = new Set<string>();
          for (const el of document.querySelectorAll("td, th, li, span, button, option, h1, h2, p")) {
            const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent ?? "").join("").trim();
            if (own) texts.add(own);
          }
          // Storage names are lower case; a proper label is capitalised, so this only
          // catches a value that reached the screen as it sits in the database.
          return [...texts].filter((t) => raw.includes(t));
        }, RAW);
        if (found.length) offenders.push(`${screen}: ${found.join(", ")}`);
      }
      expect(offenders, offenders.join(" | ")).toEqual([]);
    });
  }

  test("one screen cannot show two date orders", async ({ page }) => {
    await login(page, "ar");
    await page.goto(`${BASE}/ar/reports`);
    await page.waitForLoadState("networkidle");
    const header = await page.locator("h1").locator("..").innerText();
    const shown = await page.getByTestId("date-display-from").innerText();
    const shape = /\b(\d{2})\/(\d{2})\/(\d{4})\b/;
    const headerMatch = header.match(shape);
    const shownMatch = shown.match(shape);
    expect(headerMatch, `header shows a day-first date: ${header}`).toBeTruthy();
    expect(shownMatch, `the field shows a day-first date: ${shown}`).toBeTruthy();
    // The same day, written the same way, twice on one screen.
    expect(`${headerMatch![1]}/${headerMatch![2]}/${headerMatch![3]}`).toBe(`${shownMatch![1]}/${shownMatch![2]}/${shownMatch![3]}`);
    expect(header).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });
});

test("no screen shows a JSON object or an identifier", async ({ page }) => {
  await login(page, "ar");
  const offenders: string[] = [];
  for (const screen of [...SCREENS, "pos", "products", "labels", "transfers", "purchases"]) {
    await page.goto(`${BASE}/ar/${screen}`);
    await page.waitForLoadState("networkidle");
    const found = await page.evaluate(() => {
      const uuid = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
      const jsonish = /^\s*[{[]\s*"/;
      const hits: string[] = [];
      for (const el of document.querySelectorAll("td, th, li, span, p, h1, h2, div")) {
        // Text behind a disclosure is not on the screen until someone asks for it.
        if (el.closest("details")) continue;
        const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent ?? "").join("").trim();
        if (!own || own.length < 12) continue;
        if (uuid.test(own) || jsonish.test(own)) hits.push(own.slice(0, 80));
      }
      return hits;
    });
    if (found.length) offenders.push(`${screen}: ${found.join(" | ")}`);
  }
  expect(offenders, offenders.join("  ||  ")).toEqual([]);
});
