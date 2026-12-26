/**
 * The stock report is the one report a storekeeper can open, so it must never carry a money figure.
 * The split is a permission (`reports.stock` opens it, `reports.branch` opens the money report), and
 * this check is what keeps the page honest if someone later adds a cost column to a batch row: it
 * renders the page as a storekeeper and fails on any currency string.
 *
 *   node scripts/qa/stock-report-no-money.mjs            # against http://localhost:3100
 */
import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const base = process.env.QA_BASE || "http://localhost:3100";
const token = readFileSync(process.env.QA_TOKEN_FILE || "/tmp/tok-qa-store", "utf8").trim();
const MONEY = [/ج\.م/, /EGP/, /جنية/, /\bEGP\b/];

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  storageState: { cookies: [{ name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" }], origins: [] },
});
const page = await context.newPage();
const res = await page.goto(`${base}/ar/reports/stock`, { waitUntil: "networkidle", timeout: 60000 });
if (res.status() !== 200) {
  console.error(`stock report did not render for a storekeeper: ${res.status()} at ${page.url()}`);
  process.exit(1);
}
const text = await page.evaluate(() => document.body.innerText);
const found = MONEY.filter((re) => re.test(text)).map(String);
await browser.close();
if (found.length) {
  console.error(`money on the stock report: ${found.join(", ")}`);
  process.exit(1);
}
console.log("stock report: no money figure on the page for a storekeeper");
