import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const base = "https://pharma-phi-three.vercel.app";
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.addInitScript(() => localStorage.setItem("pharma-theme", "light"));
await ctx.addCookies([
  { name: "pharma_session", value: token, domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
  { name: "pharma_branch", value: br[1], domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
]);
const p = await ctx.newPage();
await p.goto(`${base}/ar/pos`, { waitUntil: "networkidle" });
await p.waitForTimeout(3000);
const cid = crypto.randomUUID();
await p.evaluate(async ({ cid, branch }) => {
  const d = await new Promise((res, rej) => { const r = indexedDB.open("pharma-offline"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  await new Promise((res) => { const tx = d.transaction("outbox", "readwrite"); tx.objectStore("outbox").put({ client_id: cid, branch_id: branch, shift_id: "x", created_at: new Date().toISOString(), created_offline: true, lines: [], payments: [{ method: "cash", amount: 50 }], subtotal: 50, discount: 0, tax_total: 0, total: 50, paid_total: 50, change_due: 0, status: "pending", op_id: crypto.randomUUID(), seq: 990050, type: "sale" }); tx.oncomplete = res; });
}, { cid, branch: br[1] });
await p.evaluate(() => window.dispatchEvent(new CustomEvent("pharma:queued")));
await p.waitForTimeout(2500);
await p.evaluate(() => window.scrollTo(0, 0));
await p.evaluate(() => document.querySelector('[data-testid="pos-refused-banner"] button')?.click());
await p.waitForTimeout(800);
await p.evaluate(() => { const el = document.querySelector('[data-testid="pos-refused-banner"]'); el?.scrollIntoView({ block: "center" }); });
await p.waitForTimeout(400);
await p.screenshot({ path: "/downloads/shots/N12-390-refused-open.png" });
const box = await p.$('[data-testid="pos-refused-banner"]');
if (box) await box.screenshot({ path: "/downloads/shots/N13-390-refused-crop.png" });
console.log(JSON.stringify({ banner: await p.evaluate(() => document.querySelector('[data-testid="pos-refused-banner"]')?.innerText.replace(/\n+/g, " | ")) }));
await b.close();
