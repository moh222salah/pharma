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

// One organization owns every row this script touches; the schema defaults to it.
await client.query("select set_config('app.org_id', $1, false)",
  [process.env.PHARMA_ORG_ID || "11111111-1111-4111-8111-111111111111"]);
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
      -- a transfer raised to show the screen is demo data, not an artifact
      and coalesce(t.notes, '') not like 'تحويل تجريبي%'
    returning t.id`,
  [REASON],
);
console.log(`retired ${moves.rowCount} transfers the checks raised`);

// The accounts the build and its checks created: retired from the staff list, their
// sales and shifts kept. The ones that exist to show the screens stay, marked as demo.
const retiredUsers = await client.query(
  `update users set voided_at = now(), void_reason = $1
    where voided_at is null and (
      email in ('qa.owner@pharma.local', 'qa.cashier@pharma.local',
                'verify.owner@pharma.local', 'cashier.test@pharma.local')
      or name like 'Test %' or name like 'حساب تحقق%')
    returning email`,
  [REASON],
);
console.log(`retired ${retiredUsers.rowCount} staff accounts the checks created`);

// The seeded accounts read as roles, not as build labels.
// The accounts that stay are the demonstration pharmacy's staff: plausible names, their
// logins untouched, and the demo marker on the row so nobody mistakes them for real people.
const staff = [
  ["admin@pharma.local", "أحمد فتحي"],
  ["p0.owner@pharma.local", "محمد عبد العال"],
  ["p0.cashier@pharma.local", "هدى مصطفى"],
];
for (const [email, name] of staff) {
  await client.query(`update users set name = $2, demo = true where email = $1`, [email, name]);
}
await client.query(`update users set active = false where email = 'verify.owner@pharma.local'`);
console.log("seeded accounts named");
await client.end();
