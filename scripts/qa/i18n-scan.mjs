/* Fails when a rendered page shows a raw i18n key instead of its text: a visible string that looks
   like snake_case is a missing translation, not a label. Run against a running server. */
import { chromium } from "playwright";
const B = process.env.BASE || "http://localhost:3100";
const PAGES = ["/ar/today", "/ar/pos", "/ar/stock", "/ar/stock/movements", "/ar/stock/expiry", "/ar/sales", "/ar/customers"];
const br = await chromium.launch();
const ctx = await br.newContext({ viewport: { width: 1440, height: 900 }, locale: "ar-EG" });
const p = await ctx.newPage();
await p.goto(B + "/ar/login");
await p.getByLabel("البريد الإلكتروني").fill(process.env.TEST_EMAIL);
await p.getByLabel("كلمة المرور").fill(process.env.TEST_PASS);
await p.getByRole("button", { name: "تسجيل الدخول" }).click();
await p.waitForURL(u => !String(u).includes("login"), { timeout: 30000 });
const found = [];
for (const path of PAGES) {
  await p.goto(B + path, { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(900);
  const hits = await p.evaluate(() => {
    const bad = new Set();
    const walk = (n) => {
      if (n.nodeType === 3) {
        const t = (n.textContent || "").trim();
        if (/^[a-z][a-z0-9]*(_[a-z0-9]+)+$/.test(t)) bad.add(t);
      } else if (n.nodeType === 1) {
        for (const a of n.getAttributeNames()) {
          const v = n.getAttribute(a) || "";
          if (/^[a-z][a-z0-9]*(_[a-z0-9]+)+$/.test(v.trim())) bad.add(`${a}=${v}`);
        }
        n.childNodes.forEach(walk);
      }
    };
    walk(document.body);
    return [...bad];
  });
  if (hits.length) found.push({ path, hits });
}
// A navigation label is not a body label: the sidebar's «الرئيسية» must never appear as a tile hint.
import { readdirSync, readFileSync, statSync } from "node:fs";
const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = `${dir}/${f}`;
  return statSync(p).isDirectory() ? walk(p) : (p.endsWith(".tsx") || p.endsWith(".ts") ? [p] : []);
});
const offenders = [];
for (const file of walk("src/app").concat(walk("src/components"))) {
  if (file.includes("Shell.tsx")) continue;
  const src = readFileSync(file, "utf8");
  for (const m of src.matchAll(/(?:hint)=\{t\(safe,\s*"(nav_[a-z_]+)"/g)) offenders.push({ file, key: m[1] });
}
await br.close();
if (found.length || offenders.length) {
  console.error(JSON.stringify({ ok: false, found, navKeysInBody: offenders }, null, 1));
  process.exit(1);
}
console.log(JSON.stringify({ ok: true, pages: PAGES.length, navKeysInBody: 0 }));
