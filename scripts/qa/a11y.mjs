import { chromium } from "@playwright/test";
const BASE = process.env.BASE || "http://127.0.0.1:3100";
const PASS = process.env.P0_OWNER_PASS;
const SCREENS = ["today","pos","sales","returns","products","stock","shifts","availability","transfers","purchases","reports","integrations","print","labels","customers","users","audit"];

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
await page.goto(BASE + "/ar/login");
await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await page.getByLabel("كلمة المرور").fill(PASS);
await page.getByRole("button", { name: "تسجيل الدخول" }).click();
await page.waitForURL(/\/ar\/today/);

let failures = 0;
for (const screen of SCREENS) {
  await page.goto(`${BASE}/ar/${screen}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  const report = await page.evaluate(() => {
    const issues = [];
    const html = document.documentElement;
    if (!html.getAttribute("lang")) issues.push("html has no lang");
    if (!html.getAttribute("dir")) issues.push("html has no dir");
    for (const img of document.querySelectorAll("img")) {
      if (!img.getAttribute("alt") && img.getAttribute("aria-hidden") !== "true") issues.push(`img without alt: ${img.src.slice(-40)}`);
    }
    for (const input of document.querySelectorAll("input, select, textarea")) {
      if (input.type === "hidden") continue;
      const id = input.getAttribute("id");
      const labelled = (id && document.querySelector(`label[for="${id}"]`)) || input.getAttribute("aria-label") || input.closest("label");
      if (!labelled) issues.push(`field without a label: ${input.getAttribute("name") ?? input.type}`);
    }
    for (const btn of document.querySelectorAll("button")) {
      const name = (btn.getAttribute("aria-label") || btn.innerText || "").trim();
      if (!name) issues.push("button with no accessible name");
    }
    let previous = 0;
    for (const h of document.querySelectorAll("h1,h2,h3,h4")) {
      const level = Number(h.tagName[1]);
      if (previous && level > previous + 1) issues.push(`heading jumps from h${previous} to h${level}`);
      previous = level;
    }
    const small = [...document.querySelectorAll("button, a, input, select")].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && (r.height < 44 || r.width < 44) && !el.closest("table") && !el.closest("nav");
    });
    if (small.length) issues.push(`${small.length} control(s) under 44px`);
    return { issues, h1: document.querySelectorAll("h1").length };
  });
  if (report.h1 !== 1) report.issues.push(`page has ${report.h1} h1 elements`);
  if (report.issues.length) {
    failures += 1;
    console.log(`${screen}: ${report.issues.join(" · ")}`);
  } else {
    console.log(`${screen}: clean`);
  }
}
// keyboard: the first tab stop must be visible
await page.goto(`${BASE}/ar/today`, { waitUntil: "networkidle" });
await page.keyboard.press("Tab");
const focus = await page.evaluate(() => {
  const el = document.activeElement;
  if (!el) return null;
  const style = getComputedStyle(el);
  return { tag: el.tagName, outline: style.outlineStyle + " " + style.outlineWidth, shadow: style.boxShadow.slice(0, 40) };
});
console.log("first tab stop:", JSON.stringify(focus));
console.log(failures === 0 ? "accessibility: clean across all screens" : `accessibility: ${failures} screen(s) with issues`);
await b.close();
