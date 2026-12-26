import { chromium } from "playwright";
const base = process.env.BASE ?? "https://pharma-phi-three.vercel.app";
const email = process.env.EMAIL ?? "cashier1@pharma.com";
const password = process.env.PASS ?? "cashier1@pharma.com";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const out = { base, email };
await p.goto(`${base}/ar/login`, { waitUntil: "load" });
await p.fill("#email", email);
await p.fill("#password", password);
await p.getByRole("button", { name: /تسجيل الدخول|Sign in/i }).click();
try {
  await p.waitForURL(/\/today|\/pos/, { timeout: 20000 });
  out.afterLoginUrl = p.url();
} catch {
  out.afterLoginUrl = p.url();
  out.error = await p.locator("form").innerText().catch(() => "");
}
await p.waitForTimeout(2500);
await p.screenshot({ path: "/downloads/shots/login-1-after.png" });
// the till, as the cashier gets it
await p.goto(`${base}/ar/pos`, { waitUntil: "load" });
await p.waitForSelector("[data-pos-hero]", { timeout: 25000 });
await p.waitForSelector(".pos-card", { timeout: 25000 });
await p.waitForTimeout(1500);
out.posUrl = p.url();
out.hero = await p.locator(".pos-hero-head").innerText().catch(() => "");
out.cards = await p.locator(".pos-card").count();
out.firstPrice = await p.locator(".pos-card").first().innerText().catch(() => "");
const cookies = await ctx.cookies();
out.branchCookie = (cookies.find((c) => c.name === "pharma_branch") || {}).value ?? null;
out.sessionCookie = !!(cookies.find((c) => c.name === "pharma_session"));
await p.screenshot({ path: "/downloads/shots/login-2-pos.png" });
console.log(JSON.stringify(out, null, 1));
await b.close();
