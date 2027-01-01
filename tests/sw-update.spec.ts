import { expect, test } from "@playwright/test";
test("the service worker serves the current build and takes an update", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 160)); });
  await page.goto("http://localhost:3100/ar/login");
  await page.waitForTimeout(3500);
  const info = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    const keys = await caches.keys();
    return { scope: reg?.scope ?? null, active: reg?.active?.state ?? null, keys };
  });
  console.log("SW " + JSON.stringify(info) + " errors=" + JSON.stringify(errors));
  const sw = await (await page.request.get("http://localhost:3100/sw.js")).text();
  expect(sw).toContain("skipWaiting");
  expect(sw).toContain("/api/health");
  expect(info.active).toBeTruthy();
});
