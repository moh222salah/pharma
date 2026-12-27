// Basket harness: proves the sale path writes exactly the same rows before and after the
// per-line query batching. QA database only.
import pg from 'pg';
import fs from 'fs';
import { randomUUID } from 'node:crypto';

const url = fs.readFileSync('/tmp/pharma-qa-url', 'utf8').trim();
const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await c.connect();

const BASE = 'http://localhost:3100';
const token = fs.readFileSync('/tmp/tok-qa', 'utf8').trim();
const BRANCH = 'dd7bab47-779d-4575-9c58-cf0ddd4d1946'; // BR3 الجيزة

const A = 'd904747f-c0ca-449b-86e7-d430330b0dc8'; // اكنيدو جيل 16.20 — split across two batches
const B = '5f50f0f9-b548-4cf1-a09f-909b64798eb0'; // كونجستال 50.00 — named batch
const C = '331dbabb-0e61-4164-b958-8896ec88632a'; // فينادون 37.00
const D = '597cab79-aa9e-4112-a612-cfdc5f1ee486'; // الليرجيست 9.50 — oversold offline

const mode = process.argv[2];

async function productPrice(id) {
  const { rows } = await c.query(
    `select p.id, p.name_ar, p.tax_rate::text, pp.price::text from products p
       join product_prices pp on pp.product_id = p.id and pp.branch_id = $2 where p.id = $1`,
    [id, BRANCH],
  );
  return rows[0];
}

if (mode === 'setup') {
  // One clean shelf for the split test: the original batch back to 10, and a second, earlier
  // expiring batch of 2 so FEFO has to split the line.
  const { rows: orig } = await c.query(
    `select id from batches where branch_id=$1 and product_id=$2 and batch_no not like 'QATEST%' order by expiry_date asc nulls last limit 1`,
    [BRANCH, A],
  );
  const harnessSales = `select id from sales where device_id = 'bsk-harness'`;
  await c.query(`delete from stock_movements where ref_id::text in (select id::text from sale_lines where sale_id in (${harnessSales}))`).catch((e) => console.log('mv', e.message));
  await c.query(`delete from sale_line_batches where sale_line_id in (select id from sale_lines where sale_id in (${harnessSales}))`).catch((e) => console.log('slb', e.message));
  await c.query(`delete from controlled_register where sale_id in (${harnessSales})`).catch((e) => console.log('cr', e.message));
  await c.query(`delete from customer_ledger where sale_id in (${harnessSales})`).catch((e) => console.log('cl', e.message));
  await c.query(`delete from sale_payments where sale_id in (${harnessSales})`).catch((e) => console.log('sp', e.message));
  await c.query(`delete from sale_lines where sale_id in (${harnessSales})`).catch((e) => console.log('sl', e.message));
  await c.query(`delete from sales where device_id = 'bsk-harness'`).catch((e) => console.log('sale', e.message));
  await c.query(`delete from batches where batch_no like 'QATEST%'`).catch((e) => console.log('batch cleanup', e.message));
  await c.query(`update batches set qty_on_hand = 10 where id = $1`, [orig[0].id]);
  await c.query(
    `insert into batches (branch_id, product_id, batch_no, qty_on_hand, expiry_date, received_at, cost)
     values ($1,$2,'QATEST-SPLIT',2,(now() at time zone 'Africa/Cairo')::date + 5, now() - interval '1 day', 9.00)`,
    [BRANCH, A],
  );
  const { rows: bb } = await c.query(`select id from batches where batch_no='QATEST-NAMED'`);
  if (!bb.length) {
    await c.query(
      `insert into batches (branch_id, product_id, batch_no, qty_on_hand, expiry_date, received_at, cost)
       values ($1,$2,'QATEST-NAMED',4,(now() at time zone 'Africa/Cairo')::date + 40, now(), 30.00)`,
      [BRANCH, B],
    );
  }
  const { rows: base } = await c.query(
    `select id, batch_no, qty_on_hand from batches where branch_id=$1 and product_id = any($2::uuid[]) order by id`,
    [BRANCH, [A, B, C, D]],
  );
  fs.writeFileSync('/tmp/bsk-baseline.json', JSON.stringify(base));
  console.log(JSON.stringify({ ok: true, orig: orig[0].id, batches: base.length }));
  await c.end();
  process.exit(0);
}

const label = process.argv[3];
const namedBatch = (await c.query(`select id from batches where batch_no='QATEST-NAMED' limit 1`)).rows[0].id;

async function sale(lines, extra = {}) {
  const clientId = randomUUID();
  const body = {
    client_id: clientId, branch_id: BRANCH, direct: true,
    lines, payments: [{ method: 'cash', amount: extra.total ?? 0 }],
    subtotal: 0, discount: 0, tax_total: 0, total: 0, paid_total: 0, change_due: 0,
    device_id: 'bsk-harness', ...extra,
  };
  const res = await fetch(`${BASE}/api/sales`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: `pharma_session=${token}` },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, clientId };
}

function lineOf(p, qty, extra = {}) {
  const price = Number(p.price);
  const lineTotal = Math.round(qty * price * 100) / 100;
  return {
    product_id: p.id, qty, unit_price: price, tax_rate: Number(p.tax_rate),
    line_total: lineTotal, tax_amount: Math.round(lineTotal * Number(p.tax_rate)) / 100,
    name_snapshot: p.name_ar, ...extra,
  };
}

const [pa, pb, pc, pd] = [await productPrice(A), await productPrice(B), await productPrice(C), await productPrice(D)];

if (mode === 'big') {
  // Thirty lines across thirty shelves: the basket shape that used to take ninety round trips.
  const { rows: prods } = await c.query(
    `select p.id from products p join product_prices pp on pp.product_id=p.id and pp.branch_id=$1
      where pp.price is not null and exists (select 1 from batches b where b.product_id=p.id and b.branch_id=$1 and b.qty_on_hand>0)
      order by p.name_ar limit 30`, [BRANCH],
  );
  const lines = [];
  for (const row of prods) { const p = await productPrice(row.id); lines.push(lineOf(p, 1)); }
  const t = lines.reduce((s2, l) => s2 + l.line_total, 0);
  const started = Date.now();
  const r = await sale(lines, { subtotal: t, total: t, paid_total: t });
  const ms = Date.now() - started;
  console.log(JSON.stringify({ label: process.argv[3], lines: lines.length, status: r.status, ms, sale: r.json }));
  await c.end();
  process.exit(0);
}


// Basket 1: a line that must split across two batches, the same product again (the second line may
// only take what the first left), a named batch, and a plain line.
const b1 = [lineOf(pa, 5), lineOf(pa, 3), lineOf(pb, 2, { batch_id: namedBatch }), lineOf(pc, 4)];
const t1 = b1.reduce((s, l) => s + l.line_total, 0);
const r1 = await sale(b1, { subtotal: t1, total: t1, paid_total: t1 });

// Basket 2: rung up offline against stock the server cannot cover.
const b2 = [lineOf(pd, 999)];
const t2 = b2.reduce((s, l) => s + l.line_total, 0);
const r2 = await sale(b2, { subtotal: t2, total: t2, paid_total: t2, created_offline: true });

async function dump(clientId) {
  const sale = (await c.query(`select id, subtotal::text, discount::text, tax_total::text, total::text, status, direct, shift_id, receipt_no from sales where client_id=$1`, [clientId])).rows[0];
  if (!sale) return { sale: null };
  const lines = (await c.query(
    `select p.name_ar, sl.qty, sl.unit_price::text, sl.tax_rate::text, sl.line_total::text, sl.tax_amount::text, sl.discount_share::text, sl.net_total::text, (sl.batch_id is not null) has_batch
       from sale_lines sl join products p on p.id=sl.product_id where sl.sale_id=$1 order by sl.name_snapshot, sl.qty desc`, [sale.id])).rows;
  const splits = (await c.query(
    `select p.name_ar, coalesce(b.batch_no,'NULL') batch_no, slb.quantity, slb.unit_cost::text
       from sale_line_batches slb join sale_lines sl on sl.id=slb.sale_line_id join products p on p.id=sl.product_id
       left join batches b on b.id=slb.batch_id where sl.sale_id=$1 order by p.name_ar, b.batch_no`, [sale.id])).rows;
  const moves = (await c.query(
    `select p.name_ar, coalesce(b.batch_no,'NULL') batch_no, sm.qty, sm.kind
       from stock_movements sm join products p on p.id=sm.product_id left join batches b on b.id=sm.batch_id
      where sm.ref_id::text in (select id::text from sale_lines where sale_id=$1) order by p.name_ar, b.batch_no`, [sale.id])).rows;
  const conflicts = (await c.query(`select kind, detail from sync_conflicts where client_id=$1 order by kind`, [clientId])).rows;
  const after = (await c.query(
    `select id, batch_no, qty_on_hand from batches where product_id = any($1::uuid[]) and branch_id=$2 order by id`, [[A, B, C, D], BRANCH])).rows;
  const base = JSON.parse(fs.readFileSync('/tmp/bsk-baseline.json', 'utf8'));
  const before = new Map(base.map((b) => [b.id, b.qty_on_hand]));
  const shelf = after.map((b) => ({ batch_no: b.batch_no, moved: b.qty_on_hand - (before.get(b.id) ?? b.qty_on_hand) }));
  return { sale, lines, splits, moves, conflicts, shelf };
}

const out = { label, r1: { status: r1.status, json: r1.json }, d1: await dump(r1.clientId), r2: { status: r2.status, json: r2.json }, d2: await dump(r2.clientId) };
fs.writeFileSync(`/tmp/bsk-${label}.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await c.end();
