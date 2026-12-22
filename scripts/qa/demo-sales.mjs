/**
 * Two credit sales against two demo customers, raised through the same endpoint the till
 * uses, on فرع المهندسين, so العملاء shows a balance and a statement rather than zeros.
 */
import { chromium } from "@playwright/test";
import pg from "pg";
const BASE = "http://127.0.0.1:3100";
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await db.connect();
await db.query(`update customers set notes = 'عميل تجريبي لعرض الشاشة' where active and notes is null`);
const branch = (await db.query(`select id from branches where code='BR1'`)).rows[0].id;
const custs = (await db.query(`select id, name from customers where active order by name limit 2`)).rows;
const items = (await db.query(`
  select p.id, p.name_ar, pp.price::text, p.tax_rate::text,
         (select b.id from batches b where b.product_id=p.id and b.branch_id=$1 and b.qty_on_hand>2 order by b.expiry_date limit 1) as batch_id
    from products p join product_prices pp on pp.product_id=p.id and pp.branch_id=$1
   where p.active and p.sku in ('AMX500','VLT50')`, [branch])).rows;
await db.end();

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
await page.goto(BASE + "/ar/login");
await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await page.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await page.getByRole("button", { name: "تسجيل الدخول" }).click();
await page.waitForURL(/\/ar\/today/);

const shift = await ctx.request.post(`${BASE}/api/shifts`, { data: { action: "open", branch_id: branch, opening_cash: 200 } });
const shiftId = (await shift.json().catch(() => ({}))).shift_id;
console.log("shift", shift.status(), shiftId);

for (const [i, item] of items.entries()) {
  const qty = 2;
  const unit = Number(item.price);
  const lineTotal = unit * qty;
  const tax = Math.round(lineTotal * Number(item.tax_rate)) / 100;
  const total = Math.round((lineTotal + tax) * 100) / 100;
  const res = await ctx.request.post(`${BASE}/api/sales`, {
    data: {
      client_id: crypto.randomUUID(),
      branch_id: branch,
      shift_id: shiftId,
      device_id: "demo-seed",
      created_at: new Date().toISOString(),
      lines: [{ product_id: item.id, batch_id: item.batch_id, name_snapshot: item.name_ar, qty, unit_price: unit, tax_rate: Number(item.tax_rate), line_total: lineTotal, tax_amount: tax }],
      payments: [{ method: "credit", amount: total }],
      customer_id: custs[i % custs.length].id,
      subtotal: lineTotal, discount: 0, tax_total: tax, total, paid_total: total, change_due: 0,
      status: "pending",
    },
  });
  console.log("sale", item.name_ar, res.status(), JSON.stringify(await res.json().catch(() => ({}))).slice(0, 120));
}
await b.close();
