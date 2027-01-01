/**
 * A believable pharmacy shelf: real medicine names, valid barcodes, batches and expiry
 * dates spread across the next three years, prices in EGP. This is demo data and is
 * labelled as such in CONTENT_NEEDS.md; it is never invented clinical information.
 *   DATABASE_URL=... node scripts/seed-demo.mjs
 */
import pg from "pg";
import { items, categories, favourites, suppliers, demoBarcode } from "./catalog-demo.mjs";



const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await client.connect();

// One organization owns every row this script touches; the schema defaults to it.
await client.query("select set_config('app.org_id', $1, false)",
  [process.env.PHARMA_ORG_ID || "11111111-1111-4111-8111-111111111111"]);
const branches = (await client.query(`select id, code from branches order by code`)).rows;
const today = new Date();

// Test artefacts from the build's own checks are retired from the shelf, not deleted:
// their invoices and stock movements stay for the audit trail.
await client.query(
  `update products set active = false
    where sku like 'BC-%' or sku like 'DAY-%' or sku like 'SURV-%' or sku like 'INTG-%'
       or sku like 'RET-%' or sku like 'P-100%' or name_ar like 'صنف %'`,
);

// Believable distributors, so the purchases screen does not read as test data.
for (const name of suppliers) {
  await client.query(
    `insert into suppliers (name) select $1 where not exists (select 1 from suppliers where name = $1)`,
    [name],
  );
}

// Suppliers created by the build's own checks are retired from the picker.
await client.query(`update suppliers set active = false where name like 'مورد تحقق%' or name like 'Test supplier%'`);

let made = 0;
for (const [i, [nameAr, nameEn, sku, price, cost, monthsToExpiry, form, unit]] of items.entries()) {
  const existing = await client.query(`select id from products where sku = $1`, [sku]);
  let productId = existing.rows[0]?.id;
  if (productId) {
    await client.query(
      `update products set name_ar=$2, name_en=$3, form=$4, unit=$5 where id=$1`,
      [productId, nameAr, nameEn, form, unit],
    );
  }
  if (!productId) {
    const created = await client.query(
      `insert into products (sku, barcode, name_ar, name_en, form, unit, tax_rate, min_stock, active)
       values ($1,$2,$3,$4,$5,$6,0,5,true) returning id`,
      [sku, demoBarcode(i), nameAr, nameEn, form, unit],
    );
    productId = created.rows[0].id;
    made += 1;
  }
  for (const branch of branches) {
    await client.query(
      `insert into product_prices (product_id, branch_id, price) values ($1,$2,$3)
       on conflict (product_id, branch_id) do update set price = excluded.price`,
      [productId, branch.id, price],
    );
    // Each item gets its own day: a spread from already expired to well over a year,
    // so the shelf looks like a shelf and the near-expiry flag means something.
    const offsetDays = [-21, -6, 9, 24, 38, 51, 73, 96, 118, 140, 163, 187, 214, 240, 268, 296, 325, 356, 390, 430, 470, 510, 560, 610, 660, 720, 780, 840][i % 28]
      + (branch.code === "BR2" ? 17 : 0);
    const expiry = new Date(today.getTime() + offsetDays * 86400000 + monthsToExpiry * 0);
    const batchNo = `${sku}-${String(expiry.getFullYear()).slice(2)}${String(expiry.getMonth() + 1).padStart(2, "0")}`;
    await client.query(
      `insert into batches (product_id, branch_id, batch_no, expiry_date, qty_on_hand, cost)
       values ($1,$2,$3,$4,$5,$6)
       on conflict (product_id, branch_id, batch_no, expiry_date) do update set qty_on_hand = excluded.qty_on_hand`,
      [productId, branch.id, batchNo, expiry.toISOString().slice(0, 10), 20 + ((i * 7) % 60), cost],
    );
  }
}
// A shelf a pharmacist can navigate: a category per item, and the ones reached for all day.
const categories = {'AMX500': 'مضادات حيوية', 'AUG1G': 'مضادات حيوية', 'CIP500': 'مضادات حيوية', 'AMX250S': 'مضادات حيوية', 'PCM500': 'مسكنات وخوافض حرارة', 'CNG': 'أدوية برد', 'VLT50': 'مسكنات وخوافض حرارة', 'BRF100': 'مسكنات وخوافض حرارة', 'LSC20': 'الجهاز الهضمي', 'PNT40': 'الجهاز الهضمي', 'GLP500': 'الجهاز الهضمي', 'MTF850': 'الجهاز الهضمي', 'ORS500': 'الجهاز الهضمي', 'ZRT10': 'حساسية', 'CLR10': 'حساسية', 'VNT100': 'جهاز تنفسي', 'BTD120': 'عناية ومطهرات', 'DSN1L': 'عناية ومطهرات', 'IBU400': 'مسكنات وخوافض حرارة', 'VD50K': 'فيتامينات ومكملات', 'FRG': 'فيتامينات ومكملات', 'CTR': 'فيتامينات ومكملات', 'OMG3': 'فيتامينات ومكملات', 'BTM30': 'عناية ومطهرات', 'GSZ10': 'مستلزمات طبية', 'GLV-M': 'مستلزمات طبية', 'SRG5': 'مستلزمات طبية', 'MSK3': 'مستلزمات طبية'};
const favourites = new Set(['SRG5', 'VD50K', 'ZRT10', 'PCM500', 'BTD120', 'ORS500', 'VNT100', 'CNG', 'GLP500', 'AMX500']);
for (const [sku, category] of Object.entries(categories)) {
  await client.query(`update products set category = $2, favourite = $3 where sku = $1`, [sku, category, favourites.has(sku)]);
}
console.log(`demo shelf ready: ${made} new items across ${branches.length} branches`);
await client.end();
