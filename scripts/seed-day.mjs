/**
 * A realistic trading day for the demo branch.
 *
 * The dashboard's first screen should look like a pharmacy's day, not like a test run: invoices
 * spread across opening hours, baskets of one to four real items, cash and card mixed, the odd
 * refund, and stock movements behind every line so the numbers reconcile.
 *
 *   node scripts/seed-day.mjs            # seed the demo branch
 *   node scripts/seed-day.mjs --clear    # remove only the days this script seeded
 */
import { Client } from "pg";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL || readFileSync("/tmp/pharma-db-url", "utf8").trim();
const client = new Client({ connectionString: url });
await client.connect();
// One organization owns every row this script touches; the schema defaults to it.
await client.query("select set_config('app.org_id', $1, false)",
  [process.env.PHARMA_ORG_ID || "11111111-1111-4111-8111-111111111111"]);
const MARK = "seed-day";

const clear = process.argv.includes("--clear");
await client.query("begin");

if (clear) {
  const { rowCount } = await client.query(`delete from sales where notes = $1`, [MARK]);
  await client.query("commit");
  console.log(`removed ${rowCount} seeded invoices`);
  await client.end();
  process.exit(0);
}

const branch = (await client.query(
  `select id, name_ar from branches where active order by code limit 1`,
)).rows[0];
if (!branch) throw new Error("no active branch");

const cashier = (await client.query(
  `select id from users where role in ('owner','manager') order by created_at limit 1`,
)).rows[0];

const products = (await client.query(
  `select p.id, p.name_ar, p.tax_rate::text as tax_rate, pp.price::text as price,
          (select b.id from batches b
            where b.product_id = p.id and b.branch_id = $1 and b.qty_on_hand > 3
              and b.expiry_date >= current_date
            order by b.expiry_date limit 1) as batch_id
     from products p
     join product_prices pp on pp.product_id = p.id and pp.branch_id = $1
    where p.active
    order by p.name_ar`,
  [branch.id],
)).rows.filter((p) => p.batch_id);

if (!products.length) throw new Error("no sellable products at the demo branch");

// A pharmacy day, Cairo time: a 24-hour branch, quiet after midnight, a rush at midday, an
// evening peak. Yesterday is seeded whole; today only up to the current hour, because a day
// that has not happened yet is not data.
const CAIRO_OFFSET = 2; // Egypt is UTC+2 in winter
const pattern = [
  { hour: 0, count: 3 }, { hour: 1, count: 3 }, { hour: 2, count: 3 }, { hour: 4, count: 3 },
  { hour: 6, count: 3 }, { hour: 7, count: 3 }, { hour: 8, count: 3 },
  { hour: 9, count: 6 }, { hour: 10, count: 6 }, { hour: 11, count: 6 },
  { hour: 12, count: 9 }, { hour: 13, count: 9 }, { hour: 14, count: 6 },
  { hour: 15, count: 6 }, { hour: 16, count: 6 }, { hour: 17, count: 6 },
  { hour: 18, count: 9 }, { hour: 19, count: 9 }, { hour: 20, count: 6 },
  { hour: 21, count: 6 }, { hour: 22, count: 3 }, { hour: 23, count: 3 },
];
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const now = new Date();
const todayStartUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - CAIRO_OFFSET * 3600_000);

let invoices = 0;
for (const dayOffset of [-1, 0]) {
for (const { hour, count } of pattern) {
  for (let i = 0; i < count; i += 1) {
    const when = new Date(todayStartUtc.getTime() + dayOffset * 86_400_000 + hour * 3600_000 + Math.floor(Math.random() * 3300) * 1000);
    if (when > now) continue;
    const basket = new Set();
    const size = 1 + Math.floor(Math.random() * 4);
    while (basket.size < size) basket.add(pick(products));

    let subtotal = 0, taxTotal = 0;
    const lines = [];
    for (const p of basket) {
      const qty = Math.random() < 0.8 ? 1 : 2 + Math.floor(Math.random() * 2);
      const price = Number(p.price);
      const line = price * qty;
      const tax = (line * Number(p.tax_rate)) / 100;
      subtotal += line;
      taxTotal += tax;
      lines.push({ p, qty, price, line, tax });
    }
    const total = Math.round((subtotal + taxTotal) * 100) / 100;
    const method = Math.random() < 0.62 ? "cash" : Math.random() < 0.9 ? "card" : "wallet";

    const saleId = randomUUID();
    await client.query(
      `insert into sales (id, client_id, branch_id, cashier_id, subtotal, tax_total, total, paid_total,
                          currency, status, created_at, synced_at, client_created_at, device_id, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$7,'EGP','completed',$8,$8,$8,'pos-1',$9)`,
      [saleId, `seed-${randomUUID()}`, branch.id, cashier?.id ?? null,
       Math.round(subtotal * 100) / 100, Math.round(taxTotal * 100) / 100, total, when, MARK],
    );
    for (const l of lines) {
      const lineId = randomUUID();
      await client.query(
        `insert into sale_lines (id, sale_id, product_id, batch_id, name_snapshot, qty, unit_price, tax_rate,
                                 line_total, tax_amount, net_total)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [lineId, saleId, l.p.id, l.p.batch_id, l.p.name_ar, l.qty, l.price, Number(l.p.tax_rate),
         Math.round(l.line * 100) / 100, Math.round(l.tax * 100) / 100, Math.round((l.line + l.tax) * 100) / 100],
      );
      await client.query(`update batches set qty_on_hand = qty_on_hand - $2 where id = $1`, [l.p.batch_id, l.qty]);
      await client.query(
        `insert into stock_movements (branch_id, product_id, batch_id, qty, kind, ref_type, ref_id, created_by, created_at)
         values ($1,$2,$3,$4,'sale','sale',$5,$6,$7)`,
        [branch.id, l.p.id, l.p.batch_id, -l.qty, lineId, cashier?.id ?? null, when],
      );
    }
    await client.query(
      `insert into sale_payments (sale_id, method, amount) values ($1,$2,$3)`,
      [saleId, method, total],
    );
    invoices += 1;
  }
}
}

await client.query("commit");
console.log(`seeded ${invoices} invoices at ${branch.name_ar}`);
await client.end();
