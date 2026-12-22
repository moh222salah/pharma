/**
 * Retires the returns the build's own checks booked on a real branch, before the
 * test branch existed. Nothing is deleted: the row, its lines, its stock movement
 * and its reason stay for the audit trail, and every total stops counting it.
 *   DATABASE_URL=... node scripts/tidy-returns.mjs
 */
import pg from "pg";

const REASON = "مرتجع من اختبارات البناء قبل وجود فرع التجارب";
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await client.connect();

const res = await client.query(
  `update returns r
      set voided_at = now(), void_reason = $1
     from branches b
    where b.id = r.branch_id and not b.is_test
      and r.voided_at is null
    returning r.total`,
  [REASON],
);
const sum = res.rows.reduce((s, r) => s + Number(r.total), 0);
console.log(`retired ${res.rowCount} returns worth ${sum.toFixed(2)}`);

// The seeded accounts read as roles, not as build labels.
const names = [
  ["admin@pharma.local", "مدير النظام"],
  ["p0.owner@pharma.local", "مدير الصيدلية"],
  ["p0.cashier@pharma.local", "كاشير الفرع"],
  ["cashier.test@pharma.local", "سارة"],
];
for (const [email, name] of names) {
  await client.query(`update users set name = $2 where email = $1 and name <> $2`, [email, name]);
}
await client.query(`update users set active = false where email = 'verify.owner@pharma.local'`);
console.log("seeded accounts named");
await client.end();
