import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const base = process.env.BASE ?? "http://localhost:3100";
const host = new URL(base).hostname;
const b = await chromium.launch();
const out = {};
for (const [locale, w, h] of [["ar", 390, 844], ["ar", 1440, 900], ["en", 1440, 900]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: host, path: "/", httpOnly: true, secure: host !== "localhost", sameSite: "Lax" },
    { name: "pharma_branch", value: "f3159e3b-efca-4fee-9d57-041eb22e2bb7", domain: host, path: "/", httpOnly: true, secure: host !== "localhost", sameSite: "Lax" },
  ]);
  const p = await ctx.newPage();
  await p.goto(`${base}/${locale}/users`, { waitUntil: "load" });
  await p.waitForTimeout(1000);
  const tag = `${locale}-${w}`;
  out[tag] = { scrollW: await p.evaluate(() => document.documentElement.scrollWidth) };
  // new role dialog
  await p.click("[data-testid=new-role]");
  await p.waitForTimeout(500);
  out[tag].modalScrollW = await p.evaluate(() => document.querySelector("[data-testid=perm-modal]")?.scrollWidth ?? null);
  out[tag].modalH = await p.evaluate(() => Math.round(document.querySelector("[data-testid=perm-modal]")?.getBoundingClientRect().height ?? 0));
  out[tag].cells = await p.$$eval(".perm-cell", (c) => c.length);
  out[tag].sectionRows = await p.$$eval(".perm-table tbody tr, .perm-card", (r) => r.length);
  await p.screenshot({ path: `/downloads/shots/R-${tag}.png` });
  await p.keyboard.press("Escape");
  await p.waitForTimeout(300);
  // edit an existing user's permissions
  const cands = await p.$$("[data-testid^=edit-perms]");
  for (const el of cands) {
    if (await el.isVisible()) { await el.click(); await p.waitForTimeout(500); await p.screenshot({ path: `/downloads/shots/R-${tag}-user.png` }); break; }
  }
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();
