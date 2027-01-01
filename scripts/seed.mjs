/**
 * Seeds the demo pharmacy: two branches, three users, a small demo catalogue with
 * batches and prices. Demo data is labelled as demo in the UI; it never touches
 * real records because it runs once against an empty database.
 */
import pg from "pg";
import { randomBytes, scryptSync } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

function hash(password) {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString("base64")}$${key.toString("base64")}`;
}

const ownerEmail = process.env.SEED_OWNER_EMAIL || "owner@pharma.local";
const ownerPassword = process.env.SEED_OWNER_PASSWORD;
if (!ownerPassword || ownerPassword.length < 10) {
  console.error("SEED_OWNER_PASSWORD must be set (10+ chars)");
  process.exit(1);
}

const client = new pg.Client({
  connectionString: url,
  ssl: url.includes("sslmode=require") || url.includes("neon.tech") ? { rejectUnauthorized: false } : undefined,
});
await client.connect();

// One organization owns every row this script touches; the schema defaults to it.
await client.query("select set_config('app.org_id', $1, false)",
  [process.env.PHARMA_ORG_ID || "11111111-1111-4111-8111-111111111111"]);
const branches = [
  { code: "BR1", ar: "فرع المهندسين", en: "Mohandessin branch", addr: "شارع جامعة الدول العربية، المهندسين", phone: "" },
  { code: "BR2", ar: "فرع مدينة نصر", en: "Nasr City branch", addr: "عباس العقاد، مدينة نصر", phone: "" },
];

const branchIds = {};
for (const b of branches) {
  const { rows } = await client.query(
    `insert into branches (code, name_ar, name_en, address, phone)
     values ($1,$2,$3,$4,$5)
     on conflict (org_id, code) do update set name_ar = excluded.name_ar
     returning id`,
    [b.code, b.ar, b.en, b.addr, b.phone || null],
  );
  branchIds[b.code] = rows[0].id;
}

const owner = await client.query(
  `insert into users (email, name, password_hash, role, branch_id)
   values ($1,$2,$3,'owner',null)
   on conflict (org_id, lower(email)) do update set password_hash = excluded.password_hash
   returning id`,
  [ownerEmail.toLowerCase(), "Mohamed Salah", hash(ownerPassword)],
);

// On a fresh install the migration ran before any owner existed, so the right is granted here.
await client.query("update users set platform_admin = true where id = $1", [owner.rows[0].id]);

const managerPass = process.env.SEED_MANAGER_PASSWORD;
if (managerPass && managerPass.length >= 10) {
  await client.query(
    `insert into users (email, name, password_hash, role, branch_id)
     values ($1,$2,$3,'manager',$4)
     on conflict (org_id, lower(email)) do nothing`,
    ["manager@pharma.local", "مدير الفرع", hash(managerPass), branchIds.BR1],
  );
}

const products = [
  { sku: "P-1001", barcode: "6221001001017", ar: "باراسيتامول 500 مجم أقراص", en: "Paracetamol 500mg tablets", form: "أقراص", unit: "علبة 20", tax: 0, min: 20, price: 25, batches: [{ no: "B2411", exp: "+180 days", qty: 60, cost: 16 }] },
  { sku: "P-1002", barcode: "6221001001024", ar: "أموكسيسيلين 500 مجم كبسولات", en: "Amoxicillin 500mg capsules", form: "كبسولات", unit: "علبة 16", tax: 0, min: 15, price: 68, batches: [{ no: "B2409", exp: "+75 days", qty: 24, cost: 48 }] },
  { sku: "P-1003", barcode: "6221001001031", ar: "شراب فيتامين د 50000 وحدة", en: "Vitamin D3 50000 IU syrup", form: "شراب", unit: "زجاجة 15 مل", tax: 0, min: 10, price: 95, batches: [{ no: "B2501", exp: "+40 days", qty: 12, cost: 70 }] },
  { sku: "P-1004", barcode: "6221001001048", ar: "كمامات طبية 3 طبقات", en: "3-ply medical masks", form: "مستلزمات", unit: "علبة 50", tax: 0, min: 5, price: 40, batches: [{ no: "B2405", exp: "+900 days", qty: 30, cost: 22 }] },
  { sku: "P-1005", barcode: "6221001001055", ar: "محلول معالجة الجفاف", en: "Oral rehydration solution", form: "أكياس", unit: "كيس", tax: 0, min: 30, price: 12, batches: [{ no: "B2412", exp: "+300 days", qty: 100, cost: 6 }] },
  { sku: "P-1006", barcode: "6221001001062", ar: "جهاز قياس ضغط الدم الرقمي", en: "Digital blood pressure monitor", form: "أجهزة", unit: "قطعة", tax: 0, min: 2, price: 1450, batches: [{ no: "B2401", exp: "+1800 days", qty: 4, cost: 980 }] },
];

for (const p of products) {
  const { rows } = await client.query(
    `insert into products (sku, barcode, name_ar, name_en, form, unit, tax_rate, min_stock)
     values ($1,$2,$3,$4,$5,$6,$7,$8)
     on conflict (org_id, sku) do update set name_ar = excluded.name_ar
     returning id`,
    [p.sku, p.barcode, p.ar, p.en, p.form, p.unit, p.tax, p.min],
  );
  const productId = rows[0].id;
  for (const [code, branchId] of Object.entries(branchIds)) {
    const price = code === "BR2" ? Math.round(p.price * 1.05) : p.price;
    await client.query(
      `insert into product_prices (product_id, branch_id, price) values ($1,$2,$3)
       on conflict (product_id, branch_id) do update set price = excluded.price`,
      [productId, branchId, price],
    );
    for (const b of p.batches) {
      const days = Number(b.exp.replace(/[^0-9]/g, ""));
      await client.query(
        `insert into batches (product_id, branch_id, batch_no, expiry_date, qty_on_hand, cost, supplier)
         values ($1,$2,$3, current_date + $4::int, $5, $6, $7)
         on conflict (product_id, branch_id, batch_no, expiry_date) do nothing`,
        [productId, branchId, `${b.no}-${code}`, days, code === "BR2" ? Math.max(1, Math.round(b.qty / 2)) : b.qty, b.cost, "مورد تجريبي (بيانات عرض)"],
      );
    }
  }
}

const settings = {
  vat_default: 0,
  expiry_warn_days: 90,
  receipt: {
    header_ar: "صيدلية — بيانات عرض",
    header_en: "Pharmacy — demo",
    footer_ar: "شكراً لتعاملكم معنا",
    footer_en: "Thank you",
  },
};
for (const [key, value] of Object.entries(settings)) {
  await client.query(
    `insert into settings (key, value) values ($1,$2)
     on conflict (org_id, key) do update set value = excluded.value, updated_at = now()`,
    [key, JSON.stringify(value)],
  );
}

await client.end();
console.log(`seeded: ${branches.length} branches, ${products.length} products, owner ${ownerEmail}`);
