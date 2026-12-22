/**
 * Raises the demo purchase orders through the app's own endpoint (the same POST the
 * order form sends), from the four real distributors, on فرع المهندسين. The shelf is
 * demo data and is labelled as such; these orders are part of the same demo.
 */
import { chromium } from "@playwright/test";
import pg from "pg";

const BASE = "http://127.0.0.1:3100";
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await db.connect();
const branch = (await db.query(`select id from branches where code = 'BR1'`)).rows[0].id;
const sup = Object.fromEntries((await db.query(`select name, id from suppliers where active`)).rows.map((r) => [r.name, r.id]));
const prod = Object.fromEntries((await db.query(`select sku, id from products where active`)).rows.map((r) => [r.sku, r.id]));

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
await page.goto(BASE + "/ar/login");
await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await page.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await page.getByRole("button", { name: "تسجيل الدخول" }).click();
await page.waitForURL(/\/ar\/today/);

const orders = [
  { supplier: "ابن سينا فارما", invoice: "AS-261222-01", lines: [["AMX500", 40, 42], ["PCM500", 60, 14]] },
  { supplier: "المتحدة للأدوية", invoice: "UT-261222-02", lines: [["VLT50", 30, 36], ["ZRT10", 25, 40]] },
  { supplier: "الأهرام للأدوية", invoice: "AH-261222-03", lines: [["GSZ10", 50, 12], ["MSK3", 40, 28]] },
];

for (const o of orders) {
  const res = await ctx.request.post(`${BASE}/api/purchases`, {
    data: {
      branch_id: branch,
      supplier_id: sup[o.supplier],
      invoice_no: o.invoice,
      notes: "أمر شراء تجريبي لعرض الشاشة",
      lines: o.lines.map(([sku, qty, cost]) => ({ product_id: prod[sku], qty_ordered: qty, cost })),
    },
  });
  const body = await res.json().catch(() => ({}));
  console.log(o.invoice, res.status(), body.number ?? body.error ?? "");
}
await b.close();
await db.end();
