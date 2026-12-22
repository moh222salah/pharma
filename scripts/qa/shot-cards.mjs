import { chromium } from "@playwright/test";
const BASE = process.env.BASE || "http://127.0.0.1:3100";
const OUT = "/downloads/shots";
const b = await chromium.launch();
async function signIn(page, locale = "ar") {
  await page.goto(`${BASE}/${locale}/login`);
  await page.getByLabel(locale === "ar" ? "البريد الإلكتروني" : "Email").fill("p0.owner@pharma.local");
  await page.getByLabel(locale === "ar" ? "كلمة المرور" : "Password").fill(process.env.P0_OWNER_PASS);
  await page.getByRole("button", { name: locale === "ar" ? "تسجيل الدخول" : "Sign in" }).click();
  await page.waitForURL(new RegExp(`/${locale}/today`));
}
const errors = [];
for (const [w, h, tag, dsf] of [[390, 844, "390", 2], [1440, 900, "1440", 1]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${tag}: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`${tag}: ${e}`));
  await signIn(page);
  for (const screen of ["stock", "reports"]) {
    await page.goto(`${BASE}/ar/${screen}`, { waitUntil: "load" });
    await page.waitForTimeout(1300);
    await page.screenshot({ path: `${OUT}/cards-${screen}-${tag}.png`, fullPage: false });
    const cards = await page.locator(".metric-card").allInnerTexts();
    console.log(`${screen} ${tag} cards:`, JSON.stringify(cards.map((t) => t.replace(/\s+/g, " ").trim())));
    console.log(`${screen} ${tag} hscroll:`, await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1));
    // a card must not be taller than the content box it sits in, and every 44px target holds
    const small = await page.evaluate(() => {
      const bad = [];
      for (const el of document.querySelectorAll(".metric-card")) {
        if (el.scrollHeight > el.clientHeight + 1) bad.push(el.innerText.slice(0, 30));
        if (el.scrollWidth > el.clientWidth + 1) bad.push("wide:" + el.innerText.slice(0, 30));
      }
      return bad;
    });
    console.log(`${screen} ${tag} overflowing cards:`, JSON.stringify(small));
  }
  await ctx.close();
}
console.log("console errors:", errors.length, errors.slice(0, 4));
await b.close();
