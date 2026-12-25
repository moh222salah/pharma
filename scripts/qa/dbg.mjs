import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addCookies([
  { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  { name: "pharma_branch", value: "dd7bab47-779d-4575-9c58-cf0ddd4d1946", domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
]);
const p = await ctx.newPage();
const res = await p.goto("http://localhost:3100/en/pos", { waitUntil: "load" });
await p.waitForTimeout(1500);
console.log(res.status(), p.url(), (await p.title()).slice(0, 40), (await p.evaluate(() => document.body.innerText.slice(0, 120))).replace(/\n/g, " | "));
await b.close();
