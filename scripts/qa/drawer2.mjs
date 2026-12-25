import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const b = await chromium.launch();
for (const [theme, w, h, tag] of [["light", 1440, 900, "1440-light"], ["dark", 1440, 900, "1440-dark"], ["light", 390, 844, "390-light"], ["dark", 390, 844, "390-dark"]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addInitScript((th) => localStorage.setItem("pharma-theme", th), theme);
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
    { name: "pharma_branch", value: br[1], domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  ]);
  const p = await ctx.newPage();
  await p.goto("http://localhost:3100/ar/pos", { waitUntil: "networkidle" });
  await p.waitForTimeout(1500);
  if (w > 1024) await p.click('[data-testid="pos-cart-toggle"]');
  else { const t = await p.$('[data-testid="pos-float-cart"]'); if (t) await t.click(); }
  await p.waitForTimeout(800);
  await p.screenshot({ path: `/downloads/shots/S-${tag}-cart.png` });
  await ctx.close();
}
await b.close();
console.log("done");
