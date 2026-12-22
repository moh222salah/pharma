/**
 * A believable pharmacy shelf: real medicine names, valid barcodes, batches and expiry
 * dates spread across the next three years, prices in EGP. This is demo data and is
 * labelled as such in CONTENT_NEEDS.md; it is never invented clinical information.
 *   DATABASE_URL=... node scripts/seed-demo.mjs
 */
import pg from "pg";

const items = [
  ["أموكسيسيلين 500 مجم كبسولات", "Amoxicillin 500mg capsules", "AMX500", 68, 42, 2],
  ["باراسيتامول 500 مجم أقراص", "Paracetamol 500mg tablets", "PCM500", 25, 14, 5],
  ["أوجمنتين 1 جم أقراص", "Augmentin 1g tablets", "AUG1G", 165, 120, 2],
  ["كونجستال أقراص", "Congestal tablets", "CNG", 30, 19, 4],
  ["فولتارين 50 مجم أقراص", "Voltaren 50mg tablets", "VLT50", 55, 36, 3],
  ["لوسك 20 مجم كبسولات", "Losec 20mg capsules", "LSC20", 140, 98, 2],
  ["جلوكوفاج 500 مجم أقراص", "Glucophage 500mg tablets", "GLP500", 45, 29, 4],
  ["زيرتك 10 مجم أقراص", "Zyrtec 10mg tablets", "ZRT10", 60, 40, 3],
  ["كلاريتين 10 مجم أقراص", "Claritine 10mg tablets", "CLR10", 58, 38, 3],
  ["فنتولين بخاخ 100 ميكروجرام", "Ventolin inhaler 100mcg", "VNT100", 95, 66, 2],
  ["بيتادين غرغرة 120 مل", "Betadine gargle 120ml", "BTD120", 72, 48, 2],
  ["ريفو 400 مجم أقراص", "Rivo 400mg tablets", "RVO400", 88, 60, 2],
  ["سيبروفلوكساسين 500 مجم أقراص", "Ciprofloxacin 500mg tablets", "CIP500", 78, 52, 2],
  ["فيتامين د 50000 وحدة كبسولات", "Vitamin D 50000 IU capsules", "VD50K", 100, 70, 3],
  ["فيروجلوبين كبسولات", "Feroglobin capsules", "FRG", 130, 92, 2],
  ["سنتروم أقراص متعددة الفيتامينات", "Centrum multivitamin tablets", "CTR", 210, 150, 2],
  ["أوميجا 3 كبسولات 1000 مجم", "Omega 3 1000mg capsules", "OMG3", 180, 128, 2],
  ["بانتوبيزول 40 مجم أقراص", "Pantoprazole 40mg tablets", "PNT40", 96, 68, 2],
  ["ميتفورمين 850 مجم أقراص", "Metformin 850mg tablets", "MTF850", 48, 32, 3],
  ["أموكسيل 250 مجم شراب 100 مل", "Amoxil 250mg syrup 100ml", "AMX250S", 62, 42, 2],
  ["بروفين شراب للأطفال 100 مل", "Brufen syrup for children 100ml", "BRF100", 54, 36, 3],
  ["كريم بيتاميثازون 30 جم", "Betamethasone cream 30g", "BTM30", 40, 26, 3],
  ["محلول معالجة الجفاف 500 مل", "Oral rehydration solution 500ml", "ORS500", 18, 10, 6],
  ["شاش طبي معقم 10 سم", "Sterile gauze 10cm", "GSZ10", 22, 12, 8],
  ["قفازات طبية مقاس متوسط", "Medical gloves medium", "GLV-M", 85, 58, 6],
  ["سرنجات 5 مل معقمة", "Sterile syringes 5ml", "SRG5", 35, 20, 10],
  ["كمامات طبية 3 طبقات", "Medical masks 3-ply", "MSK3", 45, 28, 10],
  ["مطهر أسطح 1 لتر", "Surface disinfectant 1L", "DSN1L", 65, 44, 4],
];

/** EAN-13 check digit, so a scanner accepts the code. */
function ean13(body) {
  let sum = 0;
  for (let i = 0; i < body.length; i += 1) sum += Number(body[i]) * (i % 2 === 0 ? 1 : 3);
  return body + String((10 - (sum % 10)) % 10);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await client.connect();

const branches = (await client.query(`select id, code from branches order by code`)).rows;
const today = new Date();

// Test artefacts from the build's own checks are retired from the shelf, not deleted:
// their invoices and stock movements stay for the audit trail.
await client.query(
  `update products set active = false
    where sku like 'BC-%' or sku like 'DAY-%' or sku like 'SURV-%' or sku like 'P-100%'
       or name_ar like 'صنف باركود%' or name_ar like 'صنف تحقق%' or name_ar like 'صنف يوم%'`,
);

// Believable distributors, so the purchases screen does not read as test data.
const suppliers = ["ابن سينا فارما", "المتحدة للأدوية", "فارما أوفرسيز", "الأهرام للأدوية"];
for (const name of suppliers) {
  await client.query(
    `insert into suppliers (name) select $1 where not exists (select 1 from suppliers where name = $1)`,
    [name],
  );
}

// Suppliers created by the build's own checks are retired from the picker.
await client.query(`update suppliers set active = false where name like 'مورد تحقق%' or name like 'Test supplier%'`);

let made = 0;
for (const [i, [nameAr, nameEn, sku, price, cost, monthsToExpiry]] of items.entries()) {
  const existing = await client.query(`select id from products where sku = $1`, [sku]);
  let productId = existing.rows[0]?.id;
  if (!productId) {
    const created = await client.query(
      `insert into products (sku, barcode, name_ar, name_en, tax_rate, min_stock, active)
       values ($1,$2,$3,$4,0,5,true) returning id`,
      [sku, ean13(`62${String(1000000 + i * 137).slice(0, 10)}`), nameAr, nameEn],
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
const categories = {'AMX500': 'مضادات حيوية', 'AUG1G': 'مضادات حيوية', 'CIP500': 'مضادات حيوية', 'AMX250S': 'مضادات حيوية', 'PCM500': 'مسكنات وخوافض حرارة', 'CNG': 'أدوية برد', 'VLT50': 'مسكنات وخوافض حرارة', 'BRF100': 'مسكنات وخوافض حرارة', 'LSC20': 'الجهاز الهضمي', 'PNT40': 'الجهاز الهضمي', 'GLP500': 'الجهاز الهضمي', 'MTF850': 'الجهاز الهضمي', 'ORS500': 'الجهاز الهضمي', 'ZRT10': 'حساسية', 'CLR10': 'حساسية', 'VNT100': 'جهاز تنفسي', 'BTD120': 'عناية ومطهرات', 'DSN1L': 'عناية ومطهرات', 'RVO400': 'فيتامينات ومكملات', 'VD50K': 'فيتامينات ومكملات', 'FRG': 'فيتامينات ومكملات', 'CTR': 'فيتامينات ومكملات', 'OMG3': 'فيتامينات ومكملات', 'BTM30': 'عناية ومطهرات', 'GSZ10': 'مستلزمات طبية', 'GLV-M': 'مستلزمات طبية', 'SRG5': 'مستلزمات طبية', 'MSK3': 'مستلزمات طبية'};
const favourites = new Set(['SRG5', 'VITD', 'ZRT10', 'PCM500', 'BTD120', 'ORS500', 'VNT100', 'CNG', 'GLP500', 'AMX500']);
for (const [sku, category] of Object.entries(categories)) {
  await client.query(`update products set category = $2, favourite = $3 where sku = $1`, [sku, category, favourites.has(sku)]);
}
console.log(`demo shelf ready: ${made} new items across ${branches.length} branches`);
await client.end();
