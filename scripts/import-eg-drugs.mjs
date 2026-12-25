/**
 * Import a branch-wide Egyptian medicine catalogue without fabricating inventory.
 * Existing product data and existing branch prices are never overwritten.
 */
import pg from "pg";

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) throw new Error("DATABASE_URL is required");

const SOURCE_URL = "https://raw.githubusercontent.com/mahmoudfalous/eg-drugs/main/data/eg_drugs.json";
const TARGET_COUNT = 1000;
const MINIMUM_COUNT = 500;

const response = await fetch(SOURCE_URL, { headers: { "user-agent": "pharma-catalog-import/1.0" } });
if (!response.ok) throw new Error(`catalog_source_http_${response.status}`);
const source = await response.json();
if (!Array.isArray(source) || source.length < MINIMUM_COUNT) throw new Error("catalog_source_invalid");

function positivePrice(value) {
  const parsed = Number(String(value ?? "").replace(/[, ]/g, ""));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function classifyForm(name, description) {
  const value = `${name ?? ""} ${description ?? ""}`.toLowerCase();
  const rules = [
    [/tablet|tabs?\b|قرص/, "أقراص"],
    [/capsule|caps?\b|كبسول/, "كبسولات"],
    [/syrup|suspension|شراب/, "شراب"],
    [/injection|ampoule|vial|حقن|امبول/, "حقن"],
    [/eye drop|ear drop|drops|قطرة/, "قطرات"],
    [/cream|كريم/, "كريم"],
    [/ointment|مرهم/, "مرهم"],
    [/gel|جل/, "جل"],
    [/spray|بخاخ/, "بخاخ"],
    [/suppositor|لبوس|تحاميل/, "لبوس"],
    [/sachet|sach\b|أكياس/, "أكياس"],
    [/powder|بودرة/, "مسحوق"],
    [/solution|محلول/, "محلول"],
    [/inhal|nebul|استنشاق/, "استنشاق"],
    [/shampoo|شامبو/, "شامبو"],
    [/lotion|لوشن/, "لوشن"],
  ];
  return rules.find(([pattern]) => pattern.test(value))?.[1] ?? "منتج دوائي";
}

function clean(value, max = 240) {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, max);
}

function uniqueRecords(records) {
  const seen = new Set();
  const selected = [];
  for (const item of records) {
    const name = clean(item.name);
    const arabic = clean(item.arabic);
    const price = positivePrice(item.price);
    if (!name || !arabic || !price) continue;
    const key = clean(item.barcode) && item.barcode_valid === "1"
      ? `barcode:${clean(item.barcode)}`
      : `name:${name.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    selected.push({ ...item, name, arabic, price });
    if (selected.length >= TARGET_COUNT) break;
  }
  if (selected.length < MINIMUM_COUNT) throw new Error(`only_${selected.length}_valid_unique_products_found`);
  return selected;
}

const products = uniqueRecords(source);
const client = new pg.Client({
  connectionString: DATABASE_URL,
  ssl: DATABASE_URL.includes("sslmode=require") || DATABASE_URL.includes("neon.tech")
    ? { rejectUnauthorized: false }
    : undefined,
});

await client.connect();
try {
  await client.query("begin");
  const { rows: branches } = await client.query("select id from branches where active = true order by code");
  if (!branches.length) throw new Error("no_active_branches");

  let inserted = 0;
  let matched = 0;
  let branchPricesAdded = 0;

  for (const item of products) {
    const sku = `EGD-${String(item.id).padStart(7, "0")}`;
    const barcode = item.barcode_valid === "1" ? clean(item.barcode, 60) || null : null;
    const unitCount = Number(item.units);
    const unit = Number.isInteger(unitCount) && unitCount > 1 ? `عبوة × ${unitCount}` : "عبوة";
    const form = classifyForm(item.name, item.description);
    const nameEn = item.name;
    const nameAr = item.arabic;
    const price = item.price;

    const existing = await client.query(
      "select id from products where sku = $1 or lower(name_en) = lower($2) or lower(name_ar) = lower($3) limit 1",
      [sku, nameEn, nameAr],
    );
    let productId;
    if (existing.rows.length) {
      productId = existing.rows[0].id;
      matched += 1;
    } else {
      const created = await client.query(
        `insert into products (sku, barcode, name_ar, name_en, form, unit, tax_rate, min_stock, active)
         values ($1,$2,$3,$4,$5,$6,0,5,true) returning id`,
        [sku, barcode, nameAr, nameEn, form, unit],
      );
      productId = created.rows[0].id;
      inserted += 1;
    }

    // Fill only missing branch price rows; never overwrite a manually maintained price.
    for (const branch of branches) {
      const result = await client.query(
        `insert into product_prices (product_id, branch_id, price)
         values ($1,$2,$3) on conflict (product_id, branch_id) do nothing returning product_id`,
        [productId, branch.id, price],
      );
      branchPricesAdded += result.rowCount ?? 0;
    }
  }

  const { rows: importedCount } = await client.query(
    "select count(*)::int as count from products where sku like 'EGD-%' and active = true",
  );
  if (importedCount[0].count < MINIMUM_COUNT) {
    throw new Error(`catalog_below_minimum_${importedCount[0].count}`);
  }
  await client.query("commit");
  console.log(JSON.stringify({
    source: "mahmoudfalous/eg-drugs",
    source_records: source.length,
    selected_records: products.length,
    inserted_products: inserted,
    matched_existing_products: matched,
    active_imported_products_total: importedCount[0].count,
    active_branches: branches.length,
    branch_prices_added: branchPricesAdded,
    stock_batches_created: 0,
    stock_movements_created: 0,
  }, null, 2));
} catch (error) {
  await client.query("rollback");
  throw error;
} finally {
  await client.end();
}
