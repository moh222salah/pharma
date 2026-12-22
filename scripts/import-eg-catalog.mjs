import pg from "pg";

const SOURCE_COMMIT = "64660b26950a13289d43107a42e4b075bbb73be5";
const SOURCE_URL = "https://raw.githubusercontent.com/mahmoudfalous/eg-drugs/64660b26950a13289d43107a42e4b075bbb73be5/data/eg_drugs.csv";
const SOURCE_NAME = "eg-drugs (CC BY 4.0)";
const BATCH_SIZE = 500;

function parseCsv(input) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (char === '"') {
      if (quoted && input[i + 1] === '"') { field += '"'; i += 1; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(field); field = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && input[i + 1] === "\n") i += 1;
      row.push(field);
      if (row.some((value) => value.length)) rows.push(row);
      row = []; field = "";
    } else field += char;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required");
console.log("Downloading the pinned Egyptian medicines reference dataset...");
const response = await fetch(SOURCE_URL, { signal: AbortSignal.timeout(60_000) });
if (!response.ok) throw new Error(`Dataset download failed: HTTP ${response.status}`);
const parsed = parseCsv((await response.text()).replace(/^\uFEFF/, ""));
const headers = parsed.shift();
const index = Object.fromEntries(headers.map((name, position) => [name, position]));
const required = ["id", "name", "arabic", "active", "company", "price", "barcode", "barcode_valid", "units", "description", "slug"];
for (const name of required) if (index[name] === undefined) throw new Error(`Dataset is missing column: ${name}`);

const records = parsed.map((row) => ({
  source_id: Number(row[index.id]),
  name_en: row[index.name]?.trim() || row[index.arabic]?.trim() || "",
  name_ar: row[index.arabic]?.trim() || row[index.name]?.trim() || "",
  active_ingredients: row[index.active]?.trim() || null,
  manufacturer: row[index.company]?.trim() || null,
  source_price: row[index.price]?.trim() || null,
  barcode: row[index.barcode]?.trim() || null,
  barcode_valid: row[index.barcode_valid] === "1",
  pack_units: row[index.units]?.trim() || null,
  source_category: row[index.description]?.trim() || "uncategorized",
  source_slug: row[index.slug]?.trim() || null,
})).filter((record) => Number.isInteger(record.source_id) && record.source_id > 0 && record.name_en);

const client = new pg.Client({
  connectionString: databaseUrl,
  ssl: databaseUrl.includes("sslmode=require") || databaseUrl.includes("neon.tech") ? { rejectUnauthorized: false } : undefined,
});
await client.connect();
try {
  await client.query("begin");
  for (let offset = 0; offset < records.length; offset += BATCH_SIZE) {
    const batch = records.slice(offset, offset + BATCH_SIZE);
    const values = [];
    const tuples = batch.map((record, rowIndex) => {
      const start = rowIndex * 11;
      values.push(record.source_id, record.name_en, record.name_ar, record.active_ingredients,
        record.manufacturer, record.source_price, record.barcode, record.barcode_valid,
        record.pack_units, record.source_category, record.source_slug);
      return `(${Array.from({ length: 11 }, (_, i) => `$${start + i + 1}`).join(",")}, '${SOURCE_COMMIT}')`;
    });
    await client.query(
      `insert into egyptian_catalog
        (source_id, name_en, name_ar, active_ingredients, manufacturer, source_price,
         barcode, barcode_valid, pack_units, source_category, source_slug, source_commit)
       values ${tuples.join(",")}
       on conflict (source_id) do update set
         name_en = excluded.name_en, name_ar = excluded.name_ar,
         active_ingredients = excluded.active_ingredients, manufacturer = excluded.manufacturer,
         source_price = excluded.source_price, barcode = excluded.barcode,
         barcode_valid = excluded.barcode_valid, pack_units = excluded.pack_units,
         source_category = excluded.source_category, source_slug = excluded.source_slug,
         source_commit = excluded.source_commit, imported_at = now()`,
      values,
    );
    console.log(`Imported ${Math.min(offset + batch.length, records.length)} / ${records.length}`);
  }
  await client.query(
    "insert into catalog_import_runs (source_name, source_commit, imported_count) values ($1, $2, $3)",
    [SOURCE_NAME, SOURCE_COMMIT, records.length],
  );
  await client.query("commit");
  console.log(`Catalogue import complete: ${records.length} reference records. No POS products, prices, stock, or batches were activated.`);
} catch (error) {
  await client.query("rollback");
  throw error;
} finally {
  await client.end();
}
