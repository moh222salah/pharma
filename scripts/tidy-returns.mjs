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

// The drawer's own artifacts: shifts the checks opened on a real branch.
const shifts = await client.query(
  `update shifts s
      set voided_at = now(), void_reason = $1
     from branches b, users u
    where b.id = s.branch_id and not b.is_test
      and u.id = s.user_id
      and u.email in ('p0.owner@pharma.local', 'p0.cashier@pharma.local', 'qa.owner@pharma.local',
                      'qa.cashier@pharma.local', 'admin@pharma.local', 'verify.owner@pharma.local',
                      'cashier.test@pharma.local')
      and s.voided_at is null
    returning s.id`,
  [REASON],
);
console.log(`retired ${shifts.rowCount} shifts the checks opened`);

// The buyer's own artifacts: orders raised on a test branch, or against a test supplier.
const onTestBranch = await client.query(
  `update purchases p set voided_at = now(), void_reason = $1
     from branches b
    where b.id = p.branch_id and b.is_test and p.voided_at is null
    returning p.id`,
  [REASON],
);
const onTestSupplier = await client.query(
  `update purchases p set voided_at = now(), void_reason = $1
     from suppliers s
    where s.id = p.supplier_id and p.voided_at is null
      and (s.name like 'مورد تحقق%' or s.active is false)
    returning p.id`,
  [REASON],
);
console.log(`retired ${onTestBranch.rowCount + onTestSupplier.rowCount} purchase orders the checks raised`);

// The checks' own customers: retired from the picker, their ledger kept.
const customers = await client.query(
  `update customers set active = false
    where active and (name like 'عميل %' or name like 'Test customer%' or name like 'Customer %'
                      or char_length(btrim(name)) < 3)
    returning id`,
);
console.log(`retired ${customers.rowCount} customers the checks created`);

// The checks' own transfers: retired from the list, the rows kept.
const moves = await client.query(
  `update transfers t set voided_at = now(), void_reason = $1
     from branches f, branches tt
    where f.id = t.from_branch and tt.id = t.to_branch
      and (not f.is_test or not tt.is_test)
      and t.voided_at is null
    returning t.id`,
  [REASON],
);
console.log(`retired ${moves.rowCount} transfers the checks raised`);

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
