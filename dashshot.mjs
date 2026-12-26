import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token","utf8").trim();
const base = process.env.BASE ?? "http://localhost:3100";
const host = new URL(base).hostname; const secure = host !== "localhost";
const b = await chromium.launch();
for (const [theme, w, h] of [["light",390,844],["dark",390,844],["light",1440,900],["dark",1440,900]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, colorScheme: theme });
  await ctx.addCookies([
    { name:"pharma_session", value: token, domain: host, path:"/", httpOnly:true, secure, sameSite:"Lax" },
    { name:"pharma_branch", value:"dd7bab47-779d-4575-9c58-cf0ddd4d1946", domain: host, path:"/", httpOnly:true, secure, sameSite:"Lax" },
  ]);
  await ctx.addInitScript((t) => { try { localStorage.setItem("pharma-theme", t); } catch {} }, theme);
  const p = await ctx.newPage();
  await p.goto(`${base}/ar/today`, { waitUntil: "load" });
  await p.waitForSelector(".card", { timeout: 25000 });
  await p.waitForTimeout(2000);
  await p.screenshot({ path: `/downloads/shots/DASH-${theme}-${w}.png`, fullPage: w === 1440 });
  await ctx.close();
}
await b.close();
console.log("ok");
