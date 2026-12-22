import { chromium } from "@playwright/test";
const BASE = "http://127.0.0.1:3100";
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.goto(BASE + "/ar/login");
await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await p.getByRole("button", { name: "تسجيل الدخول" }).click();
await p.waitForURL(/\/ar\/today/);

await p.goto(BASE + "/ar/availability", { waitUntil: "load" });
await p.waitForTimeout(1500);
const row = await p.evaluate(() => {
  const li = [...document.querySelectorAll("li")].find((e) => (e.innerText || "").includes("متاح:"));
  return li ? li.innerText.replace(/\s+/g, " ").trim() : null;
});
console.log("branch row:", JSON.stringify(row));
const wide = await p.evaluate(() => {
  const bad = [];
  for (const el of document.querySelectorAll("table, .overflow-x-auto, div")) {
    if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) bad.push(el.tagName + ":" + el.className.slice(0, 40) + " " + el.scrollWidth + ">" + el.clientWidth);
  }
  return bad.slice(0, 6);
});
console.log("overflowing boxes on availability:", JSON.stringify(wide));

await p.goto(BASE + "/ar/transfers", { waitUntil: "load" });
await p.waitForTimeout(1400);
const t = await p.evaluate(() => {
  const bad = [];
  for (const el of document.querySelectorAll("table, div, section")) {
    if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) bad.push(el.tagName + ":" + el.className.slice(0, 40) + " " + el.scrollWidth + ">" + el.clientWidth);
  }
  return bad.slice(0, 6);
});
console.log("overflowing boxes on transfers:", JSON.stringify(t));
console.log("picker cards:", await p.locator('div.md\\:hidden > div').count());
await b.close();
