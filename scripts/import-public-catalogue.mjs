/**
 * Import public Egyptian pharmacy catalogue snapshots as inactive candidates.
 * Public price-log fields: group = previous price; price = newly observed price.
 * This is not an EDA registry import and does not certify product registration.
 * Usage: DATABASE_URL=... node scripts/import-public-catalogue.mjs
 */
import pg from "pg";
import fs from "node:fs";
import { createHash } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");

const readJson = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), "utf8"));
const additions = readJson("../data/catalogue-additions-2026-12-25.json");
const snapshots = readJson("../data/catalogue-prices-2026-12-24.json");
const sourceAdd = "adwya-medicines-directory";
const sourceLog = "adwya-price-log";

const normalize = (value) => String(value ?? "").normalize("NFKC").toLowerCase()
  .replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي")
  .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ").trim().replace(/\s+/g, " ");
const productKey = (value) => { const normalized = normalize(value); const arabic = normalized.replace(/[a-z]+/g, " ").replace(/\\s+/g, " ").trim(); return arabic || normalized; };\nconst hash = (value) => createHash("sha256").update(value).digest("hex");
const cancelled = (row) => /cancelled|withdrawn|ملغي|ملغى|مسحوب/i.test([row.name_ar, row.name_en].join(" "));
const parsePreviousPrice = (value) => {
  const match = String(value ?? "").match(/[\d,]+(?:\.\d+)?/);
  const amount = match ? Number(match[0].replace(/,/g, "")) : NaN;
  return Number.isFinite(amount) && amount > 0 ? amount : null;
};
const validDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ""))) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
const forms = [
  [/اقراص|قرص|tab|tablet/i, "أقراص"], [/كبسول|caps/i, "كبسولات"],
  [/شراب|susp|syrup/i, "شراب"], [/امبول|ampoule|vial|infusion/i, "أمبول/محلول"],
  [/كريم|cream/i, "كريم"], [/مرهم|oint/i, "مرهم"], [/قطرة|قطره|drop/i, "قطرة"],
  [/لبوس|suppos/i, "لبوس"], [/بخاخ|spray|inhaler/i, "بخاخ"],
  [/اكياس|أكياس|sachet|packet/i, "أكياس"], [/جل|gel/i, "جل"], [/غسول|lotion|shampoo/i, "غسول"]
];
const inferForm = (...values) => forms.find(([regex]) => regex.test(values.join(" ")))?.[1] || "مستحضر";
const inferPack = (...values) => {
  const match = values.join(" ").match(/\b(\d+(?:\.\d+)?)\s*(قرص|اقراص|كبسولة|كبسولات|مل|مجم|جم|كيس|اكياس|امبول|tab|tabs|cap|caps|ml|mg|gm|g)\b/i);
  return match ? match[0] : null;
};

const candidates = new Map();
let cancelledRows = 0;
let invalidRows = 0;

for (const row of additions) {
  if (cancelled(row)) { cancelledRows++; continue; }
  if (!row.name_ar || !(Number(row.price) > 0)) { invalidRows++; continue; }
  const key = productKey(row.name_ar);
  if (!key) { invalidRows++; continue; }
  const id = hash(key);
  const sourceUrl = "https://adwya.org/medicines?page=" + Number(row.page || 1);
  candidates.set(id, {
    id, key, ar: String(row.name_ar).trim(), en: String(row.name_en || row.name_ar).trim(),
    category: row.category || "غير مصنف", form: row.form || inferForm(row.name_ar, row.name_en),
    manufacturer: row.manufacturer || null, active: row.active || null,
    pack: inferPack(row.name_ar, row.name_en), price: Number(row.price), date: "2026-12-25",
    source: sourceAdd, url: sourceUrl, raw: row, history: []
  });
}

for (const row of snapshots) {
  if (cancelled(row)) { cancelledRows++; continue; }
  const date = String(row.date || "");
  if (!row.name_ar || !(Number(row.price) > 0) || !validDate(date)) { invalidRows++; continue; }
  const key = normalize(row.name_ar);
  if (!key) { invalidRows++; continue; }
  const id = hash(key);
  const item = {
    id, key, ar: String(row.name_ar).trim(), en: String(row.name_ar).trim(),
    category: row.name_en && row.name_en !== "عام" ? String(row.name_en) : "غير مصنف",
    form: inferForm(row.name_ar), manufacturer: null, active: null,
    pack: inferPack(row.name_ar), price: Number(row.price), date,
    source: sourceLog, url: String(row.source || "https://adwya.org/price-log"),
    previousPrice: parsePreviousPrice(row.group), raw: row
  };
  const prior = candidates.get(id);
  if (!prior) candidates.set(id, { ...item, history: [] });
  else {
    prior.history.push(item);
    if (item.date > prior.date) {
      prior.price = item.price;
      prior.date = item.date;
      prior.source = item.source;
      prior.url = item.url;
    }
  }
}

const items = [...candidates.values()];
if (!items.length) throw new Error("No eligible public catalogue candidates found");

const db = new pg.Client({
  connectionString: url,
  ssl: /sslmode=require|neon\.tech/i.test(url) ? { rejectUnauthorized: false } : undefined
});
await db.connect();
let inserted = 0, updated = 0, observations = 0, targets = 0;

try {
  await db.query("begin");
  const branches = (await db.query("select id from branches where active and not is_test")).rows;
  if (!branches.length) throw new Error("No active non-test branches; refusing target creation");

  for (const item of items) {
    const sku = "PUB-" + item.id.slice(0, 18).toUpperCase();
    const result = await db.query(`insert into products
      (sku,barcode,name_ar,name_en,form,unit,category,tax_rate,min_stock,active,pack_size,name_raw,name_ar_source,
       source_url,market_price,market_price_seen_on,seasonal_demo,catalogue_status,market_price_source,market_price_currency,
       manufacturer,active_ingredient)
      values($1,null,$2,$3,$4,$5,$6,0,0,false,$7,$8,'public-candidate',$9,$10,$11,false,'candidate',$12,'EGP',$13,$14)
      on conflict(sku) do update set
       market_price=case when excluded.market_price_seen_on>=coalesce(products.market_price_seen_on,'1900-01-01') then excluded.market_price else products.market_price end,
       market_price_source=case when excluded.market_price_seen_on>=coalesce(products.market_price_seen_on,'1900-01-01') then excluded.market_price_source else products.market_price_source end,
       source_url=case when excluded.market_price_seen_on>=coalesce(products.market_price_seen_on,'1900-01-01') then excluded.source_url else products.source_url end,
       market_price_seen_on=greatest(coalesce(products.market_price_seen_on,'1900-01-01'),excluded.market_price_seen_on),
       manufacturer=coalesce(products.manufacturer,excluded.manufacturer),
       active_ingredient=coalesce(products.active_ingredient,excluded.active_ingredient)
      returning id,(xmax=0) as was_inserted`,
      [sku,item.ar,item.en,item.form,item.pack || item.form,item.category,item.pack,
       item.ar + " | " + item.en,item.url,item.price,item.date,item.source,item.manufacturer,item.active]);

    const productId = result.rows[0].id;
    if (result.rows[0].was_inserted) inserted++; else updated++;

    const addObservation = async (observation) => {
      const insertedObservation = await db.query(`insert into product_market_price_history
        (product_id,source,source_url,observed_price,currency,observed_on,source_record)
        values($1,$2,$3,$4,'EGP',$5,$6::jsonb)
        on conflict do nothing returning id`,
        [productId,observation.source,observation.url,observation.price,observation.date,JSON.stringify(observation.raw)]);
      observations += insertedObservation.rowCount;
    };
    await addObservation(item);
    for (const historical of item.history) await addObservation(historical);

    for (const branch of branches) {
      const target = await db.query(`insert into branch_product_stock_targets(product_id,branch_id,target_qty,source)
        values($1,$2,100,'public-catalogue-candidate')
        on conflict(product_id,branch_id) do nothing returning product_id`,[productId,branch.id]);
      targets += target.rowCount;
    }
  }
  await db.query("commit");
} catch (error) {
  await db.query("rollback");
  throw error;
} finally {
  await db.end();
}

console.log(JSON.stringify({
  sourceFiles: ["data/catalogue-additions-2026-12-25.json","data/catalogue-prices-2026-12-24.json"],
  candidateRows: items.length, inserted, updated, priceObservations: observations,
  branchTargetsCreated: targets, targetQtyPerCandidatePerBranch: 100,
  previousPriceCapturedInSourceRecord: true, cancelledExcluded: true,
  physicalStockCreated: 0, branchSellingPricesChanged: 0, newCandidatesInactive: true
}, null, 2));
