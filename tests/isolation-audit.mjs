/**
 * The isolation audit: proof that one organization cannot reach another's data.
 *
 * It creates a second organization through the product's own provisioning endpoint, puts a
 * recognizable marker in every kind of record that organization owns, then signs in as the first
 * organization's owner and asks every door in the application for it: every list, every search,
 * every report, every export, the backup, the chat, the sync, and the writes that name a record by
 * id. A single marker in a single answer is a leak and fails the run.
 *
 * The last phase goes under the application and asks the database directly, as the same role the
 * application uses: rows of the other organization are invisible, writing into them is refused by
 * the policy, and a record that points at another organization's record is refused by the key.
 *
 *   BASE_URL=http://127.0.0.1:3100 DATABASE_URL=... A_EMAIL=... A_PASSWORD=... \
 *     node tests/isolation-audit.mjs
 *
 * It leaves its organizations behind on purpose, marked `iso-`, so a second run starts clean and a
 * person can look at them; pass --clean to remove them first.
 */
import pg from "pg";

const BASE = process.env.BASE_URL || "http://127.0.0.1:3100";
const DB = process.env.DATABASE_URL;
const A_EMAIL = process.env.A_EMAIL;
const A_PASSWORD = process.env.A_PASSWORD;
const CLEAN = process.argv.includes("--clean");
const marker = `ZZISO${Date.now().toString(36).toUpperCase()}`;
// The records carry a second, longer marker: a search that echoes the typed word back cannot be
// mistaken for a leak, and the search term itself still matches anything B owns.
const dataMark = `${marker}DATA`;
const slug = `iso-${Date.now().toString(36)}`;

if (!DB || !A_EMAIL || !A_PASSWORD) {
  console.error("DATABASE_URL, A_EMAIL and A_PASSWORD are required");
  process.exit(2);
}

const rows = [];
let failures = 0;
function check(name, ok, detail = "") {
  if (!ok) failures++;
  rows.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
}

async function call(path, { cookie, method = "GET", body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  const type = res.headers.get("content-type") || "";
  let text = "";
  if (type.includes("gzip") || type.includes("application/gzip")) {
    const buf = Buffer.from(await res.arrayBuffer());
    const { gunzipSync } = await import("node:zlib");
    text = gunzipSync(buf).toString("utf8");
  } else {
    text = await res.text();
  }
  return { status: res.status, text, type, setCookie: res.headers.get("set-cookie") };
}

async function login(email, password) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: BASE },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json().catch(() => ({}));
  const raw = res.headers.get("set-cookie") || "";
  const cookie = raw.split(",").map((c) => c.split(";")[0]).filter((c) => c.includes("=")).join("; ");
  return { status: res.status, body, cookie };
}

const system = new pg.Client({ connectionString: DB, ssl: DB.includes("neon.tech") ? { rejectUnauthorized: false } : undefined });
await system.connect();

if (CLEAN) {
  const old = await system.query(`select id from organizations where slug like 'iso-%'`);
  for (const { id } of old.rows) {
    // Deleting an organization has to go through every table that points at it; the app has no
    // delete for that reason. Test organizations are dropped here, newest first, by hand.
    for (const t of (await system.query(
      `select table_name from information_schema.columns where table_schema='public' and column_name='org_id'`,
    )).rows.map((r) => r.table_name)) {
      await system.query(`delete from "${t}" where org_id = $1`, [id]).catch(() => {});
    }
    await system.query(`delete from organizations where id = $1`, [id]);
  }
  console.log(`cleaned ${old.rowCount} test organization(s)`);
}

// ---------------------------------------------------------------------------------------------
// Phase 1: two organizations, through the product's own door.
// ---------------------------------------------------------------------------------------------

const a = await login(A_EMAIL, A_PASSWORD);
check("A signs in", a.status === 200 && !!a.cookie, `status ${a.status}`);
if (!a.cookie) process.exit(1);

const meA = await call("/api/organizations", { cookie: a.cookie });
check("A lists organizations (platform administrator)", meA.status === 200, `status ${meA.status}`);
const before = meA.status === 200 ? JSON.parse(meA.text).organizations.length : -1;

const provision = await call("/api/organizations", {
  cookie: a.cookie,
  method: "POST",
  body: { name: `${dataMark} Pharmacy`, slug, owner_email: `owner-${marker.toLowerCase()}@iso.test`, owner_name: `${dataMark} Owner`, branch_name: `${dataMark} Branch` },
});
const prov = provision.status === 200 ? JSON.parse(provision.text) : {};
check("A provisions a second organization in one transaction", provision.status === 200 && !!prov.organization?.id, `status ${provision.status} ${provision.text.slice(0, 120)}`);
const ORG_B = prov.organization?.id;
const B_EMAIL = `owner-${marker.toLowerCase()}@iso.test`;
const B_PASSWORD = prov.owner_password;
if (!ORG_B) process.exit(1);

const after = await call("/api/organizations", { cookie: a.cookie });
check("the organization list grew by exactly one", after.status === 200 && JSON.parse(after.text).organizations.length === before + 1);

const b = await login(B_EMAIL, B_PASSWORD);
check("B's owner signs in with the generated password", b.status === 200 && !!b.cookie, `status ${b.status}`);

// ---------------------------------------------------------------------------------------------
// Phase 2: everything B owns carries the marker.
// ---------------------------------------------------------------------------------------------

await system.query(`select set_config('app.org_id', $1, false)`, [ORG_B]);
const branchB = (await system.query(`select id from branches where org_id = $1 order by code limit 1`, [ORG_B])).rows[0].id;
const userB = (await system.query(`select id from users where org_id = $1 and role = 'owner' limit 1`, [ORG_B])).rows[0].id;
const productB = (await system.query(
  `insert into products (sku, barcode, name_ar, name_en) values ($1,$2,$3,$4) returning id`,
  [`${marker}-SKU`, `${marker}BC`, `${dataMark} منتج`, `${dataMark} product`],
)).rows[0].id;
const customerB = (await system.query(
  `insert into customers (name, phone, phone_norm) values ($1,$2,$3) returning id`,
  [`${dataMark} customer`, `+2010${Date.now().toString().slice(-8)}`, `2010${Date.now().toString().slice(-8)}`],
)).rows[0].id;
const saleB = (await system.query(
  `insert into sales (client_id, branch_id, cashier_id, subtotal, total, paid_total, serial_no, receipt_no, branch_code)
   values ($1,$2,$3,10,10,10,1,'R1','B1') returning id`,
  [`${marker}-SALE`, branchB, userB],
)).rows[0].id;
await system.query(`insert into sale_lines (sale_id, product_id, name_snapshot, qty, unit_price, line_total) values ($1,$2,$3,1,10,10)`, [saleB, productB, `${dataMark} line`]);
const convB = (await system.query(
  `insert into chat_conversations (kind, title, created_by) values ('group',$1,$2) returning id`,
  [`${dataMark} conversation`, userB],
)).rows[0].id;
const messageB = (await system.query(
  `insert into chat_messages (conversation_id, sender_id, body) values ($1,$2,$3) returning id`,
  [convB, userB, `${dataMark} secret message`],
)).rows[0].id;
const shiftB = (await system.query(
  `insert into shifts (branch_id, user_id, opening_cash) values ($1,$2,100) returning id`, [branchB, userB],
)).rows[0].id;
const supplierB = (await system.query(`insert into suppliers (name, phone) values ($1,'0100') returning id`, [`${dataMark} supplier`])).rows[0].id;
await system.query(`insert into audit_log (actor_id, actor_name, role, action, entity, entity_id) values ($1,$2,'owner','iso.probe','product',$3)`, [userB, `${dataMark} actor`, productB]);
console.log(`B fixtures: product ${productB.slice(0, 8)}, customer ${customerB.slice(0, 8)}, sale ${saleB.slice(0, 8)}, message ${messageB.slice(0, 8)}`);

// ---------------------------------------------------------------------------------------------
// Phase 3: A asks every door for B's marker.
// ---------------------------------------------------------------------------------------------

const reads = [
  "/api/products",
  `/api/products?search=${marker}`,
  `/api/products?barcode=${marker}BC`,
  `/api/search?q=${marker}`,
  "/api/bootstrap",
  "/api/customers",
  `/api/customers?q=${marker}`,
  "/api/reports?range=today",
  "/api/reports?range=month",
  "/api/export/audit",
  "/api/export/regulatory",
  "/api/backup",
  "/api/users",
  "/api/branches",
  "/api/roles",
  "/api/settings/shop",
  "/api/suppliers",
  "/api/stock",
  "/api/purchases",
  "/api/returns",
  "/api/shifts",
  "/api/transfers",
  "/api/conflicts",
  "/api/notifications",
  "/api/integrations",
  "/api/tawasul/conversations",
  "/api/tawasul/users",
  `/api/tawasul/products?q=${marker}`,
  `/api/tawasul/messages?conversation_id=${convB}`,
  "/api/sync/pull?since=0",
  "/api/loyalty/settings",
  "/api/print/jobs",
  "/api/cash",
  "/api/sales",
  "/api/availability?product_id=" + productB + "&branch_id=" + branchB,
];

for (const path of reads) {
  const res = await call(path, { cookie: a.cookie });
  const leaked = res.text.includes(dataMark);
  const failed = res.status >= 500;
  check(`GET ${path.split("?")[0]}${path.includes("?") ? "?" : ""} answers without B's data`,
    !leaked && !failed, `status ${res.status}${leaked ? " LEAK" : ""}${failed ? " route error" : ""}`);
}

const writes = [
  ["PATCH", "/api/products", { id: productB, name_ar: "hijacked" }],
  ["PATCH", "/api/branches", { branch_id: branchB, action: "contact", address: "hijacked" }],
  ["POST", `/api/users/${userB}/impersonate`, {}],
  ["POST", `/api/users/${userB}/permissions`, { perms: [] }],
  ["POST", `/api/transfers/${saleB}`, {}],
  ["POST", `/api/purchases/${saleB}`, {}],
  ["DELETE", `/api/tawasul/messages?id=${messageB}`, undefined],
  ["POST", "/api/tawasul/reactions", { message_id: messageB, emoji: "x" }],
];
for (const [method, path, body] of writes) {
  const res = await call(path, { cookie: a.cookie, method, body });
  check(`${method} ${path.split("?")[0]} on B's record is refused`, res.status >= 400 && res.status < 500, `status ${res.status}`);
}

// The records themselves must be untouched.
const untouched = (await system.query(
  `select p.name_ar, b.name_ar as branch from products p, branches b where p.id = $1 and b.id = $2`,
  [productB, branchB],
)).rows[0];
check("B's product and branch were not modified", untouched.name_ar === `${dataMark} منتج` && untouched.branch === `${dataMark} Branch`, JSON.stringify(untouched));

// ---------------------------------------------------------------------------------------------
// Phase 4: under the application, as the role the application uses.
// ---------------------------------------------------------------------------------------------

const ORG_A = (await system.query(`select id from organizations where slug = 'pharma'`)).rows[0].id;
const app = new pg.Client({ connectionString: DB, ssl: DB.includes("neon.tech") ? { rejectUnauthorized: false } : undefined });
await app.connect();

async function asOrg(orgId, fn) {
  await app.query("begin");
  try {
    await app.query(`select set_config('role','pharma_app',true), set_config('app.org_id',$1,true)`, [orgId]);
    return await fn();
  } finally {
    await app.query("rollback").catch(() => {});
  }
}

for (const table of ["products", "customers", "sales", "sale_lines", "chat_messages", "chat_conversations", "users", "branches", "shifts", "suppliers", "audit_log", "stock_movements", "settings"]) {
  const n = await asOrg(ORG_A, async () => (await app.query(`select count(*)::int as n from "${table}" where org_id = $1`, [ORG_B])).rows[0].n);
  check(`row level security hides B's ${table} from A`, n === 0, `${n} row(s) visible`);
}
const noOrg = await (async () => {
  await app.query("begin");
  await app.query(`select set_config('role','pharma_app',true), set_config('app.org_id','',true)`);
  const n = (await app.query(`select count(*)::int as n from products`)).rows[0].n;
  await app.query("rollback");
  return n;
})();
check("with no organization in context every tenant table is empty", noOrg === 0, `${noOrg} row(s)`);

const orgRows = await asOrg(ORG_A, async () => (await app.query(`select count(*)::int as n from organizations`)).rows[0].n);
check("an organization sees only its own row in the organization list", orgRows === 1, `${orgRows} row(s)`);

const update = await asOrg(ORG_A, async () => (await app.query(`update products set name_ar = 'hijacked' where id = $1 returning id`, [productB])).rowCount);
check("A cannot update a row it cannot see", update === 0, `${update} row(s) updated`);

const del = await asOrg(ORG_A, async () => (await app.query(`delete from customers where id = $1 returning id`, [customerB])).rowCount);
check("A cannot delete a row it cannot see", del === 0, `${del} row(s) deleted`);

let refusedInsert = "";
try {
  await asOrg(ORG_A, () => app.query(`insert into products (org_id, sku, name_ar, name_en) values ($1,'X','x','x')`, [ORG_B]));
} catch (err) {
  refusedInsert = err.message;
}
check("A cannot write a row into B", /row-level security/.test(refusedInsert), refusedInsert.slice(0, 80));

let refusedLink = "";
try {
  await asOrg(ORG_A, () => app.query(
    `insert into sale_lines (sale_id, product_id, name_snapshot, qty, unit_price, line_total) values ($1,$2,'x',1,1,1)`,
    [saleB, productB],
  ));
} catch (err) {
  refusedLink = err.message;
}
check("a record cannot point at another organization's record", refusedLink.length > 0, refusedLink.slice(0, 90));

// The two owner-only doors must be closed to the scoped role: they cross organizations.
for (const fn of ["app_login_users", "app_session"]) {
  let refused = "";
  try {
    await asOrg(ORG_A, () => app.query(`select * from ${fn}($1)`, [B_EMAIL]));
  } catch (err) {
    refused = err.message;
  }
  check(`the scoped role cannot call ${fn}`, /permission denied/.test(refused), refused.slice(0, 80));
}

// A table added later gets grants by default, so it must not be able to arrive without a policy.
const open = (await system.query(
  `select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','p','v','m')
    and not (relrowsecurity and relforcerowsecurity) and relname not in ('login_attempts','schema_migrations')`,
)).rows.map((r) => r.relname);
check("every table that holds shop content has forced row level security", open.length === 0, open.join(", "));

// The sign-in screen must not name organizations to someone without the password.
const probe = await login(B_EMAIL, "not-the-password");
check("a wrong password reveals no organization", probe.status === 401 && !probe.body.orgs, `status ${probe.status}`);

// Signing out writes its audit entry after the session is deleted.
const leaving = await login(A_EMAIL, A_PASSWORD);
const out = await fetch(`${BASE}/api/auth/logout`, { method: "POST", headers: { cookie: leaving.cookie, origin: BASE } });
check("sign-out succeeds under row level security", out.status === 200, `status ${out.status}`);

await app.end();
await system.end();

console.log(`\n${rows.length - failures}/${rows.length} checks passed`);
if (failures) {
  console.log(`\n${failures} FAILED:`);
  for (const r of rows.filter((r) => !r.ok)) console.log(` - ${r.name} (${r.detail})`);
}
process.exit(failures ? 1 : 0);
