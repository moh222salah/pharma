import { test, expect, type Page } from "@playwright/test";
import { gunzipSync } from "node:zlib";

/** Installation, the worker's storage rules and the owner's backup. Run against a local database. */
const owner = process.env.E2E_EMAIL!;
const password = process.env.E2E_PASSWORD!;
const cashier = process.env.P0_CASHIER!;
const cashierPass = process.env.P0_CASHIER_PASS!;

async function signIn(page: Page, email: string, pass: string) {
  await page.goto("/en/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(pass);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/en\/(today|pos)/);
}

const storedPages = (page: Page) =>
  page.evaluate(async () => {
    const names = (await caches.keys()).filter((k) => k.endsWith("-pages"));
    const all = await Promise.all(names.map(async (n) => (await (await caches.open(n)).keys()).map((r) => new URL(r.url).pathname)));
    return all.flat();
  });

test("both manifests and every icon are served", async ({ request }) => {
  for (const path of ["/manifest.webmanifest", "/manifest-ar.webmanifest"]) {
    const manifest = await (await request.get(path)).json();
    expect(manifest.display).toBe("standalone");
    expect(manifest.id).toBe("/");
    for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBeTruthy();
  }
});

test("install banner offers, dismisses and reopens", async ({ page }) => {
  await signIn(page, owner, password);
  await page.evaluate(() => {
    const e = Object.assign(new Event("beforeinstallprompt"), { prompt: async () => {}, userChoice: Promise.resolve({ outcome: "dismissed" }) });
    window.dispatchEvent(e);
  });
  await expect(page.getByTestId("install-banner")).toBeVisible();
  await page.getByTestId("install-later").click();
  await expect(page.getByTestId("install-banner")).toBeHidden();
  await page.getByTestId("nav-install").first().click();
  await expect(page.getByTestId("install-banner")).toBeVisible();
});

test("only offline screens are stored, sign-out drops them, others fall back offline", async ({ page, context }) => {
  await signIn(page, owner, password);
  await page.goto("/en/pos");
  await page.waitForFunction(() => document.documentElement.dataset.shellCached === "1");
  await page.goto("/en/products");
  await page.goto("/en/reports");
  const stored = await storedPages(page);
  expect(stored).toContain("/en/pos");
  expect(stored.filter((p) => !/\/(ar|en)\/(login|pos|shifts)/.test(p))).toEqual([]);

  await context.setOffline(true);
  await page.goto("/en/products");
  await expect(page.getByTestId("offline-page")).toBeVisible();
  await context.setOffline(false);

  await page.goto("/en/today");
  await page.getByTestId("header-signout").click();
  await page.waitForURL(/\/en\/login/);
  expect((await storedPages(page)).filter((p) => /pos|shifts/.test(p))).toEqual([]);
});

test("backup is the owner's alone and reads back", async ({ page, playwright, baseURL }) => {
  const anon = await playwright.request.newContext({ baseURL });
  expect((await anon.get("/api/backup")).status()).toBe(401);
  await signIn(page, cashier, cashierPass);
  expect((await page.request.get("/api/backup")).status()).toBe(403);
  await page.context().clearCookies();
  await signIn(page, owner, password);
  const res = await page.request.get("/api/backup");
  expect(res.status()).toBe(200);
  const lines = gunzipSync(await res.body()).toString("utf8").trim().split("\n").map((l) => JSON.parse(l));
  expect(lines[0].format).toBe("pharma-backup-1");
  expect(lines[0].tables).not.toContain("sessions");
  expect(lines.filter((l) => l.t === "users").every((l) => !("password_hash" in l.r))).toBeTruthy();
  expect(lines.some((l) => l.t === "products")).toBeTruthy();

  await page.goto("/en/settings");
  const download = page.waitForEvent("download");
  await page.getByTestId("backup-now").click();
  expect((await download).suggestedFilename()).toMatch(/^pharma-backup-.*\.jsonl\.gz$/);
});
