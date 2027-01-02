/* Two organisations, each trying to reach the other. Run against a DISPOSABLE migrated database
   with the app serving on PW_BASE_URL. Needs DATABASE_URL (table owner), A_EMAIL, A_PASS, B_EMAIL, B_PASS. */
import pg from "pg";
import { createHash, randomUUID } from "node:crypto";
import { gunzipSync } from "node:zlib";

const base = process.env.PW_BASE_URL || "http://localhost:3000";
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

let passed = 0;
const failures = [];
const check = (name, ok, extra = "") => (ok ? passed++ : failures.push(`${name} ${extra}`.trim()));
const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const sha = (v) => createHash("sha256").update(v).digest("hex");

const who = async (email) => (await rows(
  `select u.id, u.org_id, (select id from branches b where b.org_id = u.org_id order by code limit 1) as branch
     from users u where email = $1`, [email]))[0];
const A = await who(process.env.A_EMAIL);
const B = await who(process.env.B_EMAIL);

async function login(email, password) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`login ${email}: ${res.status} ${await res.text()}`);
  return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}
async function call(cookie, path, body, method) {
  const res = await fetch(`${base}${path}`, {
    method: method || (body ? "POST" : "GET"),
    headers: { cookie, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  const buf = Buffer.from(await res.arrayBuffer());
  const text = (buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf) : buf).toString("utf8");
  return { status: res.status, text };
}
const cookieA = await login(process.env.A_EMAIL, process.env.A_PASS);
const cookieB = await login(process.env.B_EMAIL, process.env.B_PASS);

/* ---- B writes marked data through the application ---- */
const mark = `ZZSECRET${Date.now()}`;
const shared = String(Date.now()).slice(-10);
const made = [
  await call(cookieB, "/api/products", { name_ar: mark, name_en: mark, sku: `S-${shared}`, barcode: `622${shared}`, prices: { [B.branch]: 10 } }),
  await call(cookieA, "/api/products", { name_ar: "A item", name_en: "A item", sku: `S-${shared}`, barcode: `622${shared}` }),
  await call(cookieB, "/api/customers", { name: mark, phone: `01${shared.slice(-9)}` }),
  await call(cookieB, "/api/suppliers", { name: mark }),
];
check("B creates a product", made[0].status === 200, made[0].text);
check("A may reuse B's SKU and barcode", made[1].status === 200, made[1].text);
check("B creates a customer", made[2].status === 200, made[2].text);
check("B creates a supplier", made[3].status === 200, made[3].text);
const [bProduct] = await rows("select id from products where org_id = $1 and name_ar = $2", [B.org_id, mark]);
const [bCustomer] = await rows("select id from customers where org_id = $1 and name = $2", [B.org_id, mark]);
const leak = (text) => [mark, B.id, B.branch, B.org_id, bProduct?.id, bCustomer?.id].some((s) => s && text.includes(s));

/* ---- A reads everything, naming B's ids ---- */
const reads = [
  "/api/products", `/api/products?branch_id=${B.branch}`, `/api/bootstrap?branch_id=${B.branch}`, "/api/bootstrap",
  "/api/customers", `/api/customers?q=${mark}`, `/api/customers?id=${bCustomer?.id}`, "/api/suppliers",
  `/api/search?q=${mark}`, "/api/search?q=a", `/api/reports?branch_id=${B.branch}`, "/api/reports", "/api/users",
  "/api/branches", "/api/roles", "/api/backup", "/api/export/audit", "/api/export/regulatory", "/api/notifications",
  "/api/sync/pull?since=0", `/api/sync/pull?since=0&branch_id=${B.branch}`, "/api/stock", `/api/stock?branch_id=${B.branch}`,
  `/api/availability?product_id=${bProduct?.id}`, "/api/purchases", "/api/transfers", "/api/shifts", "/api/returns",
  "/api/sales", "/api/cash", "/api/conflicts", "/api/integrations", "/api/settings/shop", "/api/loyalty/settings",
  `/api/loyalty/customer?id=${bCustomer?.id}`, `/api/loyalty/customer?customer_id=${bCustomer?.id}`,
  "/api/tawasul/users", "/api/tawasul/conversations", `/api/tawasul/products?q=${mark}`, "/api/print/jobs",
  "/ar/products", "/ar/customers", "/ar/users", "/ar/reports", "/ar/stock", "/ar/today", "/ar/audit",
];
const status = {};
for (const path of reads) {
  const res = await call(cookieA, path);
  status[res.status] = (status[res.status] || 0) + 1;
  // A query string echoed back is not a leak, so the marker typed by A is taken out first.
  const body = path.includes(mark) ? res.text.replace(new RegExp(`(q|query)["=:]+${mark}`, "g"), "") : res.text;
  const probe = path.includes("?") ? body.split(path.split("?")[1]).join("") : body;
  const hit = path.includes(mark) || path.includes(B.branch) || path.includes(bCustomer?.id) || path.includes(bProduct?.id)
    ? probe.includes(`"${bProduct?.id}"`) && !path.includes(bProduct?.id) || probe.includes(`01${shared.slice(-9)}`)
    : leak(probe);
  check(`A reads ${path}`, !hit, `(${res.status}) leaked`);
  check(`no server error ${path}`, res.status < 500, res.text.slice(0, 200));
}
const own = await call(cookieB, "/api/products");
check("B still sees its own product", own.text.includes(mark));

/* ---- A tries to change B ---- */
const before = JSON.stringify(await rows(
  `select (select count(*) from sales where org_id = $1) s, (select count(*) from batches where org_id = $1) b,
          (select name from users where id = $2) n, (select count(*) from sessions where org_id = $1) se,
          (select name_ar from products where id = $3) p, (select count(*) from product_prices where org_id = $1) pr`,
  [B.org_id, B.id, bProduct.id]));
const attacks = [
  ["impersonate", `/api/users/${B.id}/impersonate`, {}],
  ["edit user", "/api/users", { id: B.id, name: "owned", active: false }, "PATCH"],
  ["edit product", "/api/products", { id: bProduct.id, name_ar: "owned", name_en: "owned" }, "PATCH"],
  ["edit permissions", `/api/users/${B.id}/permissions`, { perms: [] }, "PUT"],
  ["price on B branch", "/api/products", { name_ar: "x", name_en: "x", sku: `x-${Date.now()}`, prices: { [B.branch]: 1 } }],
  ["sale on B branch", "/api/sales", { client_id: randomUUID(), branch_id: B.branch, lines: [{ product_id: bProduct.id, qty: 1, unit_price: 1 }], payments: [{ method: "cash", amount: 1 }] }],
  ["stock into B branch", "/api/stock", { product_id: bProduct.id, branch_id: B.branch, qty: 5, batch_no: "X", expiry_date: "2030-01-01" }],
  ["shift on B branch", "/api/shifts", { action: "open", branch_id: B.branch, opening_cash: 0 }],
  ["message B user", "/api/tawasul/conversations", { kind: "direct", user_id: B.id, member_ids: [B.id] }],
];
for (const [name, path, body, method] of attacks) {
  const res = await call(cookieA, path, body, method);
  check(`attack ${name} refused or harmless`, !leak(res.text), `(${res.status}) leaked`);
}
const after = JSON.stringify(await rows(
  `select (select count(*) from sales where org_id = $1) s, (select count(*) from batches where org_id = $1) b,
          (select name from users where id = $2) n, (select count(*) from sessions where org_id = $1) se,
          (select name_ar from products where id = $3) p, (select count(*) from product_prices where org_id = $1) pr`,
  [B.org_id, B.id, bProduct.id]));
check("B's data unchanged after attacks", before === after, `${before} ${after}`);

/* ---- a visitor with no session, once there are two organisations ---- */
await db.query(
  `insert into settings (org_id, key, value) values ($1,'shop_profile',$2)
   on conflict (org_id, key) do update set value = excluded.value`,
  [B.org_id, JSON.stringify({ identity: { name_ar: mark, name_en: mark } })]);
for (const path of ["/ar/login", "/en/login"]) {
  const res = await call("", path);
  check(`visitor reads ${path}`, res.status === 200 && !res.text.includes(mark), `(${res.status})`);
}
const ownShop = await call(cookieA, "/ar/today");
check("A's screens never carry B's shop name", !ownShop.text.includes(mark));

/* ---- the database itself ---- */
const open = (await rows(
  `select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
      and c.relname not in ('schema_migrations','login_attempts','tenant_role_templates','tenant_permission_templates')
      and (not c.relrowsecurity or not exists (select 1 from pg_policy p where p.polrelid = c.oid))`)).map((r) => r.relname);
check("every tenant table has row level security", open.length === 0, open.join(","));
const tables = (await rows(
  `select table_name as t from information_schema.columns where table_schema = 'public' and column_name = 'org_id'`)).map((r) => r.t);

async function asApp(token, fn) {
  await db.query("begin");
  try {
    await db.query("set local role pharma_app");
    await db.query("select set_config('app.session', $1, true)", [token]);
    return await fn();
  } finally {
    await db.query("rollback");
  }
}
const refused = async (token, sql, p = []) => {
  try {
    await asApp(token, async () => { await db.query(sql, p); await db.query("set constraints all immediate"); });
    return false;
  } catch {
    return true;
  }
};
const hashes = {};
for (const [k, cookie] of [["A", cookieA], ["B", cookieB]]) hashes[k] = sha(/pharma_session=([^;]+)/.exec(cookie)[1]);
for (const [me, other] of [["A", B], ["B", A]]) {
  for (const t of tables) {
    await asApp(hashes[me], async () => {
      const seen = (await db.query(`select count(*)::int n from ${t} where org_id = $1`, [other.org_id])).rows[0].n;
      check(`${me} selects nothing of the other from ${t}`, seen === 0, String(seen));
    });
    for (const sql of [`update ${t} set org_id = org_id where org_id = $1`, `delete from ${t} where org_id = $1`]) {
      try {
        const n = await asApp(hashes[me], async () => (await db.query(sql, [other.org_id])).rowCount);
        check(`${me} ${sql}`, n === 0, String(n));
      } catch {
        passed++; // no privilege at all
      }
    }
  }
}
for (const t of tables) {
  const n = await asApp("", async () => (await db.query(`select count(*)::int n from ${t}`)).rows[0].n);
  check(`no session, no rows in ${t}`, n === 0, String(n));
}
const spoofed = await asApp("", async () => {
  await db.query("select set_config('app.org_id', $1, true)", [B.org_id]);
  return (await db.query("select count(*)::int n from products")).rows[0].n;
});
check("app.org_id cannot be spoofed", spoofed === 0);
check("cannot insert into another organisation", await refused(hashes.A, "insert into suppliers (org_id, name) values ($1,'x')", [B.org_id]));
check("cannot reference another organisation's branch", await refused(hashes.A,
  "insert into product_prices (product_id, branch_id, price) select id, $1, 1 from products limit 1", [B.branch]));
check("cannot reference another organisation's user", await refused(hashes.A,
  "insert into chat_conversations (kind, title, created_by) values ('group','x',$1)", [B.id]));
check("cannot insert a session", await refused(hashes.A,
  "insert into sessions (org_id, token_hash, user_id, expires_at) values ($1,'x',$2, now() + interval '1 hour')", [B.org_id, B.id]));
check("cannot impersonate across organisations", await refused(hashes.A,
  "select app_create_session($1,'y', now() + interval '1 hour', null, $2)", [B.id, A.id]));
check("cannot open organisations", await refused(hashes.A, "select app_create_organization('x','x@x.x','x','x','x','x','x')"));

await db.end();
console.log(`passed ${passed}, failed ${failures.length}`, "statuses", JSON.stringify(status));
for (const f of failures) console.log("FAIL", f.slice(0, 400));
process.exit(failures.length ? 1 : 0);
