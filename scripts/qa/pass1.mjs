import { chromium } from "@playwright/test";
const BASE = "http://127.0.0.1:3100";
const OUT = "/downloads/shots";
const b = await chromium.launch();
const errors = [];
for (const [w, h, tag, dsf] of [[390, 844, "390", 2], [1440, 900, "1440", 1]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${tag}: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`${tag}: ${e}`));
  await page.goto(BASE + "/ar/login");
  await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await page.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/);

  const routes = ["today", "pos", "sales", "products", "stock", "reports", "customers", "users"];
  const leaks = [];
  for (const r of routes) {
    await page.goto(`${BASE}/ar/${r}`, { waitUntil: "load" });
    await page.waitForTimeout(400);
    const dockVisible = await page.evaluate(() => {
      const d = document.querySelector(".dock");
      if (!d) return false;
      const st = getComputedStyle(d);
      const r = d.getBoundingClientRect();
      return st.display !== "none" && st.visibility !== "hidden" && r.height > 0 && r.bottom > window.innerHeight - 80;
    });
    if (dockVisible) leaks.push(r);
  }
  console.log(`${tag} routes showing the phone dock:`, JSON.stringify(leaks));

  await page.goto(`${BASE}/ar/today`, { waitUntil: "load" });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/p1-header-${tag}.png` });

  // the instant search, typed into, at both widths
  if (tag === "1440") {
    await page.getByTestId("global-search").click();
    await page.getByTestId("global-search").fill("باراسيتامول");
    await page.waitForTimeout(700);
    const hits = await page.locator("div.fixed button, .absolute button").allInnerTexts().catch(() => []);
    console.log("search hits (1440):", JSON.stringify(hits.slice(0, 4).map(t => t.replace(/\s+/g, " ").trim())));
    await page.screenshot({ path: `${OUT}/p1-search-1440.png` });
  } else {
    await page.getByTestId("global-search-mobile").click();
    await page.waitForTimeout(300);
    const mobileInput = page.getByTestId("global-search-mobile-input");
    await mobileInput.fill("عميل");
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/p1-search-390.png` });
  }
  const overflow = await page.evaluate(() => {
    const bad = [];
    for (const el of document.querySelectorAll("table, div, section")) if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) bad.push(el.tagName);
    return bad.slice(0, 4);
  });
  console.log(`${tag} overflow:`, JSON.stringify(overflow), "hscroll:", await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1));
  await ctx.close();
}
console.log("console errors:", errors.length, errors.slice(0, 3));
await b.close();
