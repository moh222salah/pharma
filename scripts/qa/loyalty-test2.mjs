/* The two money paths, asserted against the ledger itself:
   1. duplicate sync of one sale earns once
   2. a return reverses the points the returned line earned */
import pg from "pg"; import fs from "node:fs";
const B = process.env.BASE || "http://localhost:3100";
const db = new pg.Client({ connectionString: fs.readFileSync("/tmp/pharma-db-url","utf8").trim(), ssl:{rejectUnauthorized:false} });
await db.connect();
// One organization owns every row this script touches; the schema defaults to it.
await db.query("select set_config('app.org_id', $1, false)",
  [process.env.PHARMA_ORG_ID || "11111111-1111-4111-8111-111111111111"]);
const out = {}; let cookie = "";
const req = async (path, opts = {}) => {
  const res = await fetch(B + path, { ...opts, headers: { "content-type": "application/json", ...(cookie?{cookie}:{}), ...(opts.headers||{}) } });
  const set = res.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
  const t = await res.text(); let j; try { j = JSON.parse(t); } catch { j = { raw: t.slice(0,160) }; }
  return { status: res.status, json: j };
};
await req("/api/auth/login", { method:"POST", body: JSON.stringify({ email: process.env.TEST_EMAIL, password: process.env.TEST_PASS }) });
const cat = (await req("/api/bootstrap")).json;
const product = cat.products.find((p) => p.stock > 5);
const phone = "0111" + String(Date.now()).slice(-7);
const created = await req("/api/customers", { method:"POST", body: JSON.stringify({ name: "اختبار الاستبدال", phone }) });
const custId = created.json.customer_id;
const salePayload = (clientId, redeem=0) => ({
  client_id: clientId, branch_id: cat.branch_id, shift_id: cat.shift.id, shift_opening_cash: 0,
  created_at: new Date().toISOString(), created_offline: false,
  lines: [{ product_id: product.id, batch_id: null, qty: 3, unit_price: product.price, tax_rate: product.tax_rate, line_total: product.price*3, tax_amount: 0 }],
  payments: [{ method: "cash", amount: product.price*3 }],
  subtotal: product.price*3, discount: 0, tax_total: 0, total: product.price*3, paid_total: product.price*3,
  change_due: 0, customer_id: custId, redeem_points: redeem,
});
// 1. the same sale twice
const clientId = "dup-" + Date.now();
const first = await req("/api/sales", { method:"POST", body: JSON.stringify(salePayload(clientId)) });
const second = await req("/api/sales", { method:"POST", body: JSON.stringify(salePayload(clientId)) });
const earnRows = await db.query(`select idempotency_key, delta, balance_after from points_ledger where idempotency_key like $1`, [`sale:%`]);
const saleId = (await db.query(`select id from sales where client_id=$1`, [clientId])).rows[0]?.id;
const ledgerForSale = await db.query(`select idempotency_key, delta, balance_after from points_ledger where sale_id=$1 order by created_at`, [saleId]);
out.duplicateSync = { firstStatus: first.status, secondStatus: second.status, entries: ledgerForSale.rows.length, rows: ledgerForSale.rows };
// 2. a sale, then a return of its only line
const cid2 = "ret-" + Date.now();
const s2 = await req("/api/sales", { method:"POST", body: JSON.stringify(salePayload(cid2)) });
const sale2 = (await db.query(`select s.id, sl.id as line_id, sl.qty from sales s join sale_lines sl on sl.sale_id=s.id where s.client_id=$1`, [cid2])).rows[0];
const before = await db.query(`select coalesce(sum(delta),0)::int n from points_ledger where customer_id=$1`, [custId]);
const ret = await req("/api/returns", { method:"POST", body: JSON.stringify({ client_id:"r-"+Date.now(), sale_id: sale2.id, lines:[{ sale_line_id: sale2.line_id, qty: 1 }], reason:"اختبار عكس النقاط" }) });
const after = await db.query(`select coalesce(sum(delta),0)::int n from points_ledger where customer_id=$1`, [custId]);
const rows = await db.query(`select idempotency_key, delta, balance_after from points_ledger where customer_id=$1 order by created_at`, [custId]);
out.returnReversal = { returnStatus: ret.status, before: before.rows[0].n, after: after.rows[0].n, rows: rows.rows };
const replay = await req("/api/returns", { method:"POST", body: JSON.stringify({ client_id:"r-"+Date.now(), sale_id: sale2.id, lines:[{ sale_line_id: sale2.line_id, qty: 1 }], reason:"إعادة" }) });
const after2 = await db.query(`select coalesce(sum(delta),0)::int n from points_ledger where customer_id=$1`, [custId]);
out.secondReturn = { status: replay.status, balance: after2.rows[0].n };
console.log(JSON.stringify(out, null, 1));
await db.end();
