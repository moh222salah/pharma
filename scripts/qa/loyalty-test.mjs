/* End-to-end loyalty test against a running server: earn, idempotency, redeem, reverse, rebuild. */
const B = process.env.BASE || "http://localhost:3100";
const out = {};
let cookie = "";
const req = async (path, opts = {}) => {
  const res = await fetch(B + path, {
    ...opts,
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...(opts.headers || {}) },
  });
  const set = res.headers.get("set-cookie");
  if (set) cookie = set.split(";")[0];
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 200) }; }
  return { status: res.status, json };
};
const login = await req("/api/auth/login", { method: "POST", body: JSON.stringify({ email: process.env.TEST_EMAIL || "p0.cashier@pharma.local", password: process.env.TEST_PASS }) });
out.login = login.status;
const branch = (await req("/api/bootstrap")).json?.branch_id;
const prod = (await req("/api/availability?q=")).json;
const cat = (await req("/api/bootstrap")).json;
const shiftId = cat.shift?.id ?? null;
out.shift = shiftId;
const product = cat.products.find((p) => p.stock > 0);
out.product = { sku: product.sku, price: product.price };

const phone = "0100" + String(Date.now()).slice(-7);
const created = await req("/api/customers", { method: "POST", body: JSON.stringify({ name: "عميل اختبار الولاء", phone }) });
out.create = { status: created.status, id: created.json.customer?.id ?? created.json.id, duplicate: created.json.duplicate ?? false };
const custId = created.json.customer?.id ?? created.json.id;
const dup = await req("/api/customers", { method: "POST", body: JSON.stringify({ name: "نفس الرقم", phone }) });
out.duplicate = { status: dup.status, duplicate: dup.json.duplicate ?? false, sameId: (dup.json.customer?.id ?? dup.json.id) === custId };

const saleBody = (clientId, qty = 2, redeem = 0) => ({
  client_id: clientId, branch_id: branch, shift_id: shiftId,
  shift_opening_cash: 0, created_at: new Date().toISOString(), created_offline: false,
  lines: [{ product_id: product.id, batch_id: null, qty, unit_price: product.price, tax_rate: product.tax_rate, line_total: product.price * qty, tax_amount: 0 }],
  payments: [{ method: "cash", amount: product.price * qty }],
  subtotal: product.price * qty, discount: 0, tax_total: 0, total: product.price * qty,
  paid_total: product.price * qty, change_due: 0, customer_id: custId, redeem_points: redeem,
});
const s1 = await req("/api/sales", { method: "POST", body: JSON.stringify(saleBody("loyal-" + Date.now())) });
out.sale1 = { status: s1.status, ok: s1.json.ok, receipt: s1.json.receipt_no };
const again = await req("/api/sales", { method: "POST", body: JSON.stringify(saleBody(s1.json.client_id ?? "x")) });
const snap1 = await req(`/api/loyalty/customer?id=${custId}`);
out.afterEarn = snap1.json.customer?.points;
const s2 = await req("/api/sales", { method: "POST", body: JSON.stringify(saleBody("loyal-" + Date.now() + "-2", 2, 5)) });
const snap2 = await req(`/api/loyalty/customer?id=${custId}`);
out.afterRedeem = { points: snap2.json.customer?.points, quote: snap2.json.quote, status: s2.status };
const ret = await req("/api/returns", { method: "POST", body: JSON.stringify({ client_id: "ret-" + Date.now(), sale_client_id: s2.json.client_id ?? "", lines: [{ sale_line_index: 0, qty: 1 }], reason: "اختبار الولاء" }) });
const snap3 = await req(`/api/loyalty/customer?id=${custId}`);
out.afterReturn = { status: ret.status, points: snap3.json.customer?.points };
const rebuild = await req("/api/loyalty/rebuild", { method: "POST" });
out.rebuild = { status: rebuild.status, body: rebuild.json };
console.log(JSON.stringify(out, null, 1));
