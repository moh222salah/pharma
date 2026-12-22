import { chromium } from "@playwright/test";
import pg from "pg";
const BASE = "http://127.0.0.1:3100";
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await db.connect();
const br = Object.fromEntries((await db.query(`select code, id from branches where not is_test`)).rows.map(r=>[r.code, r.id]));
const stock = (await db.query(`
  select b.id batch_id
    from batches b join products p on p.id=b.product_id
   where b.branch_id=$1 and b.qty_on_hand > 5 and p.active and b.expiry_date >= current_date
   order by b.expiry_date limit 3`, [br.BR1])).rows;
await db.end();

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
await page.goto(BASE + "/ar/login");
await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await page.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await page.getByRole("button", { name: "تسجيل الدخول" }).click();
await page.waitForURL(/\/ar\/today/);

const made = [];
for (const [i, batch] of stock.slice(0, 2).entries()) {
  const res = await ctx.request.post(`${BASE}/api/transfers`, {
    data: { from_branch: br.BR1, to_branch: br.BR2, notes: "تحويل تجريبي لعرض الشاشة", lines: [{ batch_id: batch.batch_id, qty: i === 0 ? 3 : 2 }] },
  });
  const body = await res.json().catch(() => ({}));
  console.log("transfer", i, res.status(), body.number ?? body.error ?? "");
  if (body.id) made.push(body.id);
}
if (made[1]) {
  const r = await ctx.request.post(`${BASE}/api/transfers`, { data: { action: "receive", transfer_id: made[1] } }).catch(() => null);
  console.log("receive", r ? r.status() : "no action");
}
await b.close();
