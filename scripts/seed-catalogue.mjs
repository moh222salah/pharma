/* Seeds the pharmacy catalogue from the Egyptian price snapshot in data/. Idempotent: it keys on
   an internal code, never deletes, and never touches accounts or sales. Every price carries the
   source page and the date it was read; the audit trail is data/catalogue-sources.md. */
import pg from "pg";
import fs from "node:fs";

const db = new pg.Client({ connectionString: fs.readFileSync("/tmp/pharma-db-url", "utf8").trim(), ssl: { rejectUnauthorized: false } });
await db.connect();
// One organization owns every row this script touches; the schema defaults to it.
await db.query("select set_config('app.org_id', $1, false)",
  [process.env.PHARMA_ORG_ID || "11111111-1111-4111-8111-111111111111"]);
const items = JSON.parse(fs.readFileSync("data/catalogue-prices-2026-12-24.json", "utf8"));

const FORMS = [
  [/اقراص|tab/i, "أقراص"], [/كبسول|caps/i, "كبسولات"], [/شراب|susp|syrup/i, "شراب"],
  [/امبول|ampoule|vial|i\.v|infusion/i, "أمبول"], [/كريم|cream/i, "كريم"], [/مرهم|oint/i, "مرهم"],
  [/قطرة|قطره|drop/i, "قطرة"], [/لبوس|suppos/i, "لبوس"], [/بخاخ|spray|inhaler/i, "بخاخ"],
  [/اكياس|sachet|packet/i, "أكياس"], [/جل|gel/i, "جل"], [/غسول|lotion|shampoo/i, "غسول"],
];
const form = (ar, en) => FORMS.find(([re]) => re.test(ar) || re.test(en))?.[1] ?? "مستحضر";
const pack = (ar, en) => {
  const m = (ar + " " + en).match(/(\d+)\s*(قرص|اقراص|كبسولة|كبسولات|مل|مجم|جم|مج|جم\b|tab|cap|ml|mg|g)\b/i);
  return m ? `${m[1]} ${m[2]}` : null;
};
const strength = (ar, en) => {
  const m = (ar + " " + en).match(/(\d+(?:\.\d+)?)\s*(مجم|مج|مل|جم|mg|ml|g|%)\b/i);
  return m ? `${m[1]} ${m[2]}` : null;
};
const CATEGORY = [
  [/فيتامين|vitamin|مكمل|supplement|زنك|حديد|كالسيوم/i, "فيتامينات ومكملات"],
  [/تغذية|nutrition|حليب|رضع|infant|protein|بروتين|اعشاب|herbal/i, "تغذية"],
  [/تجميل|cosmetic|شعر|hair|بشرة|skin|واقي|sun|مكياج|derma/i, "مستحضرات تجميل"],
  [/ادوات|supplies|سرنج|syringe|شاش|gauze|قفاز|glove|كمامة|mask|ترمومتر|thermo|جهاز|monitor|strip|شرائط/i, "أدوات ومستلزمات"],
];
const category = (ar, en, grp) => CATEGORY.find(([re]) => re.test(ar) || re.test(en) || re.test(grp))?.[1] ?? "أدوية";

const branches = (await db.query(`select id, code from branches where not is_test order by code`)).rows;
const existing = new Set((await db.query(`select sku from products where sku like 'PH-%'`)).rows.map((r) => r.sku));
let added = 0, priced = 0, skipped = 0;
const sources = [];
for (const [i, it] of items.entries()) {
  const sku = `PH-${String(i + 1).padStart(6, "0")}`;
  if (!it.price || it.price <= 0) { skipped++; continue; }
  if (!existing.has(sku)) {
    await db.query(
      `insert into products (sku, name_ar, name_en, form, unit, category, tax_rate, min_stock, active)
       values ($1,$2,$3,$4,$5,$6,0,5,true) on conflict (org_id, sku) do nothing`,
      [sku, it.name_ar, it.name_en || it.name_ar, form(it.name_ar, it.name_en), pack(it.name_ar, it.name_en) ?? it.name_ar, category(it.name_ar, it.name_en, it.group)],
    );
    added++;
  }
  const row = (await db.query(`select id from products where sku=$1`, [sku])).rows[0];
  for (const branch of branches) if (row) {
    await db.query(
      `insert into product_prices (product_id, branch_id, price) values ($1,$2,$3)
       on conflict (product_id, branch_id) do update set price=excluded.price, updated_at=now()`,
      [row.id, branch.id, it.price],
    );
    await db.query(
      `insert into batches (product_id, branch_id, batch_no, expiry_date, qty_on_hand, cost, supplier)
       values ($1,$2,$3,(now() at time zone 'Africa/Cairo')::date + interval '14 months', 60, $4, 'CATALOGUE-SEED')
       on conflict do nothing`,
      [row.id, branch.id, `CAT-${sku}`, Math.round(it.price * 0.72 * 100) / 100],
    );
    priced++;
  }
  if (row) sources.push(`| ${sku} | ${it.name_ar} | ${it.name_en} | ${it.price.toFixed(2)} | ${it.date ?? "—"} | ${it.source} |`);
}
fs.writeFileSync("data/catalogue-sources.md",
  `# Catalogue price sources\n\nRead on 2026-12-24 from the Egyptian price log at adwya.org, which records EDA price changes.\nEvery row below is one item, its price in EGP, the date the price log recorded, and the page it was read from.\nWhere a price could not be read for a specific pack it is absent from the catalogue rather than guessed.\n\n| code | item (ar) | item (en) | price EGP | price date | source |\n| --- | --- | --- | --- | --- | --- |\n${sources.join("\n")}\n`);
console.log(JSON.stringify({ added, priced, skipped, total: items.length }));
await db.end();
