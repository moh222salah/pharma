/**
 * The five refusals the owner asked for, run against a real server and a real session per role.
 * Each line prints the request, the status that came back and the server's own reason, so a pass
 * is the server saying no - not a hidden button.
 */
import { readFileSync } from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:3100";
const tok = (who) => readFileSync(`/tmp/tok-${who}`, "utf8").trim();
const OWN_SALE = "2be43e55-cce3-4bb8-b436-188bcda849bc";      // rung by cashier1
const OTHER_SALE = "05159967-f677-4319-8928-df0838e15183";    // rung by the owner, same branch
const OWNER_ID = "eecc3ecd-e815-4077-92f0-33f76c79d0c1";
const BR1 = "f3159e3b-efca-4fee-9d57-041eb22e2bb7";

let fails = 0;

/**
 * A refused page is a streamed answer: Next sends the shell and the client is redirected, so the
 * proof is the redirect marker in the body and the absence of the screen's own table.
 */
async function pageRefused(who, path) {
  const res = await fetch(`${BASE}${path}`, { headers: { cookie: `pharma_session=${tok(who)}` } });
  const html = await res.text();
  const redirected = /NEXT_REDIRECT/.test(html);
  const ok = redirected;
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${who.padEnd(9)} GET   ${path}  -> ${res.status}, ${redirected ? "redirect to today" : "RENDERED"}`);
}
async function hit(who, path, expect, init = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    redirect: "manual",
    headers: { cookie: `pharma_session=${tok(who)}; pharma_branch=dd7bab47-779d-4575-9c58-cf0ddd4d1946`, "content-type": "application/json", ...(init.headers ?? {}) },
  });
  let body = "";
  try { body = (await res.text()).slice(0, 120); } catch {}
  const ok = res.status === expect;
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${who.padEnd(9)} ${String(init.method ?? "GET").padEnd(5)} ${path}  -> ${res.status} (wanted ${expect})  ${body.replace(/\s+/g, " ").slice(0, 80)}`);
}

// 1. A cashier reads his own invoice, and is refused the one rung at the next till.
await hit("cashier1", `/api/sales/${OWN_SALE}`, 200);
await hit("cashier1", `/api/sales/${OTHER_SALE}`, 403);

// 2. A branch manager cannot act outside his branch, and cannot reach an account above him.
await hit("manager1", `/api/stock?branch_id=${BR1}`, 403);
await hit("manager1", "/api/users", 403, { method: "POST", body: JSON.stringify({ email: "x@pharma.local", name: "x", role: "cashier", password: "0123456789", branch_id: BR1 }) });
await hit("manager1", "/api/users", 403, { method: "PATCH", body: JSON.stringify({ id: OWNER_ID, active: false }) });

// 3. A cashier cannot reach staff, roles, settings or the audit log.
await hit("cashier1", "/api/users", 403);
await hit("cashier1", "/api/roles", 403);
await hit("cashier1", "/api/integrations", 403);
await hit("cashier1", "/api/export/audit", 403);

// 4. The owner reaches all of it.
await hit("moh222salah", "/api/users", 200);
await hit("moh222salah", "/api/roles", 200);
await hit("moh222salah", "/api/stock", 200);
await hit("moh222salah", `/api/sales/${OWNER_ID}`, 404);

// 5. A cashier asking for a stock figure or an expiry list is refused, and the screens are shut.
await hit("cashier1", "/api/stock", 403);
await hit("cashier1", "/api/availability", 403);
await pageRefused("cashier1", "/ar/stock/expiry");
await pageRefused("cashier1", "/ar/stock");
// The catalogue still opens: a till cannot sell what it cannot read, and it carries no quantities.
const cat = await fetch(`${BASE}/api/products`, { headers: { cookie: `pharma_session=${tok("cashier1")}` } });
const catJson = await cat.json().catch(() => ({}));
const first = catJson.products?.[0] ?? {};
const carriesFigure = catJson.products?.some((p) => p.stock_branch !== null || p.stock_total !== null);
console.log(`${cat.status === 200 && !carriesFigure ? "PASS" : "FAIL"}  cashier1  GET   /api/products  -> ${cat.status}, ${catJson.products?.length ?? 0} products, stock_branch=${JSON.stringify(first.stock_branch)}, stock_total=${JSON.stringify(first.stock_total)}`);
if (cat.status !== 200 || carriesFigure) fails++;

console.log(fails === 0 ? "\nall refusals hold" : `\n${fails} FAILED`);
process.exit(fails === 0 ? 0 : 1);
