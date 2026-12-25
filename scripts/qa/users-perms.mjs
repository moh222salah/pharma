import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const base = process.env.BASE ?? "http://localhost:3100";
const host = new URL(base).hostname;
const b = await chromium.launch();
const out = {};
for (const [locale, w, h] of [["ar", 390, 844], ["en", 1440, 900]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: host, path: "/", httpOnly: true, secure: host !== "localhost", sameSite: "Lax" },
    { name: "pharma_branch", value: "f3159e3b-efca-4fee-9d57-041eb22e2bb7", domain: host, path: "/", httpOnly: true, secure: host !== "localhost", sameSite: "Lax" },
  ]);
  const p = await ctx.newPage();
  await p.goto(`${base}/${locale}/users`, { waitUntil: "load" });
  await p.waitForTimeout(1200);
  const rows = await p.$$eval("[data-table=users] tbody tr", (trs) =>
    trs.map((tr) => [...tr.querySelectorAll("td")].map((td) => td.innerText.replace(/\s+/g, " ").trim())));
  out[`${locale}-${w}`] = { rows, url: p.url(), scrollW: await p.evaluate(() => document.documentElement.scrollWidth) };
  await p.screenshot({ path: `/downloads/shots/U-${locale}-${w}.png` });
  // open the permission list and shoot it
  const vis = [];
  for (const el of await p.$$("details.perm")) { if (await el.isVisible()) vis.push(el); }
  if (vis[0]) { await vis[0].evaluate((el) => { el.open = true; }); await p.waitForTimeout(600); }
  out[`${locale}-${w}`].openCount = await p.$$eval("details.perm[open]", (d) => d.length);
  const perms = await p.$$eval(".perm-list li", (lis) => lis.map((li) => li.innerText.replace(/\s+/g, " ").trim()));
  out[`${locale}-${w}`].perms = perms;
  await p.screenshot({ path: `/downloads/shots/U-${locale}-${w}-perms.png` });
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();
