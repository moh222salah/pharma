import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const BR = "f3159e3b-efca-4fee-9d57-041eb22e2bb7";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.addCookies([
  { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  { name: "pharma_branch", value: BR, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
]);
const p = await ctx.newPage();
await p.goto("http://localhost:3100/ar/pos", { waitUntil: "networkidle" });
await p.waitForTimeout(1800);
await p.click('[data-testid="header-brand"]');
await p.waitForTimeout(1300);
const rows = await p.evaluate(() => [...document.querySelectorAll('[data-testid="branch-switcher"] .stagger-in')].map((r) => r.innerText.replace(/\s+/g, " ").trim().slice(0, 46)));
console.log(JSON.stringify(rows, null, 1));
await p.screenshot({ path: "/downloads/shots/PICKER-2.png" });
await b.close();
