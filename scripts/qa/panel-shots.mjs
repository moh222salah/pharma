import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const base = "https://pharma-phi-three.vercel.app";
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const b = await chromium.launch();
for (const [tag, w, h, theme] of [["390-light", 390, 844, "light"], ["1440-light", 1440, 900, "light"]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addInitScript((th) => localStorage.setItem("pharma-theme", th), theme);
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
    { name: "pharma_branch", value: br[1], domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
  ]);
  const p = await ctx.newPage();
  await p.goto(`${base}/ar/pos`, { waitUntil: "networkidle" });
  await p.waitForTimeout(3200);
  const sel = w < 768 ? '[data-testid="global-search-mobile-input"]' : '[data-testid="global-search"]';
  const inputs = await p.$$(sel);
  for (const i of inputs) { if (await i.isVisible()) { await i.click(); break; } }
  await p.waitForTimeout(900);
  const open = await p.evaluate(() => Boolean(document.querySelector("[data-search-sheet]")));
  await p.screenshot({ path: `/downloads/shots/P-${tag}.png` });
  console.log(tag, "panelOpen:", open);
  await ctx.close();
}
await b.close();
