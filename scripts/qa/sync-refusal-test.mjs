import { chromium } from "playwright";
import fs from "node:fs";
import pg from "pg";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const base = "https://pharma-phi-three.vercel.app";
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const db = new pg.Client({ connectionString: fs.readFileSync("/tmp/pharma-db-url", "utf8").trim() });
await db.connect();
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.addInitScript(() => localStorage.setItem("pharma-theme", "light"));
await ctx.addCookies([
  { name: "pharma_session", value: token, domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
  { name: "pharma_branch", value: br[1], domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
]);
const p = await ctx.newPage();
const out = {};
await p.goto(`${base}/ar/pos`, { waitUntil: "networkidle" });
await p.waitForTimeout(3500);
const opId = crypto.randomUUID();
// 1. the server refuses an empty sale, twice, with the same answer both times
out.server = await p.evaluate(async ({ opId, branch }) => {
  const body = { device_id: "test-device-refusal", ops: [{ op_id: opId, seq: 990001, type: "sale", occurred_at: new Date().toISOString(), payload: { client_id: opId, branch_id: branch, shift_id: null, lines: [], payments: [], subtotal: 0, discount: 0, tax_total: 0, total: 0, paid_total: 0, change_due: 0, created_at: new Date().toISOString() } }] };
  const send = async () => (await fetch("/api/sync/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json();
  const first = await send();
  const second = await send();
  return { first: first.results?.[0], second: second.results?.[0] };
}, { opId, branch: br[1] });
out.storedRow = (await db.query("select result from sync_ops where op_id = $1", [opId])).rows[0] ?? null;
// 2. the till keeps a refused sale instead of dropping it
const clientId = crypto.randomUUID();
await p.evaluate(async ({ clientId, branch }) => {
  const open = () => new Promise((res, rej) => { const r = indexedDB.open("pharma-offline"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const d = await open();
  await new Promise((res, rej) => {
    const tx = d.transaction("outbox", "readwrite");
    tx.objectStore("outbox").put({
      client_id: clientId, branch_id: branch, shift_id: "x", created_at: new Date().toISOString(), created_offline: true,
      lines: [], payments: [{ method: "cash", amount: 50 }], subtotal: 50, discount: 0, tax_total: 0, total: 50, paid_total: 50, change_due: 0,
      status: "pending", op_id: crypto.randomUUID(), seq: 990002, type: "sale",
    });
    tx.oncomplete = () => res(true); tx.onerror = () => rej(tx.error);
  });
}, { clientId, branch: br[1] });
await p.evaluate(() => window.dispatchEvent(new CustomEvent("pharma:queued")));
await p.waitForTimeout(2500);
await p.evaluate(() => window.dispatchEvent(new CustomEvent("pharma:queued")));
await p.waitForTimeout(2500);
out.client = await p.evaluate(({ clientId }) => new Promise((res) => {
  const r = indexedDB.open("pharma-offline");
  r.onsuccess = () => { const g = r.result.transaction("outbox", "readonly").objectStore("outbox").get(clientId); g.onsuccess = () => res(g.result ? { stillThere: true, status: g.result.status, error: g.result.last_error } : { stillThere: false }); };
}), { clientId });
out.banner = await p.evaluate(() => { const el = document.querySelector('[data-testid="pos-refused-banner"]'); return el ? el.innerText.replace(/\n+/g, " | ") : null; });
await p.evaluate(() => { const b = document.querySelector('[data-testid="pos-refused-banner"] button'); if (b) b.click(); });
await p.waitForTimeout(700);
await p.screenshot({ path: "/downloads/shots/N11-390-refused.png" });
out.bannerOpen = await p.evaluate(() => document.querySelector('[data-testid="pos-refused-banner"]')?.innerText.replace(/\n+/g, " | "));
// clean up the two bookkeeping rows this test created (no sale, no stock, no money was written)
await db.query("delete from sync_ops where op_id = $1", [opId]);
const clientOp = await db.query("select op_id from sync_ops where payload->>'client_id' = $1", [clientId]);
for (const row of clientOp.rows) await db.query("delete from sync_ops where op_id = $1", [row.op_id]);
out.salesCount = (await db.query("select count(*)::int c from sales")).rows[0].c;
console.log(JSON.stringify(out, null, 1));
await b.close(); await db.end();
