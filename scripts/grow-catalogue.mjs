/* Grows the catalogue from the Egyptian drug directory snapshot and opens a uniform shelf.
   Set-based and idempotent: it keys on the internal code and on the opening batch number, so a
   second run adds nothing. Prices come only from the source page; an item with no readable price
   never enters. It never touches sales, counters, shifts or accounts. */
import pg from "pg";
import fs from "node:fs";

const db = new pg.Client({ connectionString: fs.readFileSync("/tmp/pharma-db-url", "utf8").replace("&channel_binding=require", "").trim(), ssl: { rejectUnauthorized: false } });
await db.connect();
// One organization owns every row this script touches; the schema defaults to it.
await db.query("select set_config('app.org_id', $1, false)",
  [process.env.PHARMA_ORG_ID || "11111111-1111-4111-8111-111111111111"]);
await db.query("set statement_timeout = '110s'");

const QTY = Number(process.env.OPENING_QTY || 100);
const items = JSON.parse(fs.readFileSync("data/catalogue-additions-2026-12-25.json", "utf8"));

const FORMS = [
  [/اقراص|tab/i, "أقراص"], [/كبسول|caps/i, "كبسولات"], [/شراب|susp|syrup/i, "شراب"],
  [/امبول|ampoule|vial|i\.v|infusion/i, "أمبول"], [/كريم|cream/i, "كريم"], [/مرهم|oint/i, "مرهم"],
  [/قطرة|قطره|drop/i, "قطرة"], [/لبوس|suppos/i, "لبوس"], [/بخاخ|spray|inhaler/i, "بخاخ"],
  [/اكياس|sachet|packet/i, "أكياس"], [/جل|gel/i, "جل"], [/غسول|lotion|shampoo/i, "غسول"],
];
const form = (ar, en) => FORMS.find(([re]) => re.test(ar) || re.test(en))?.[1] ?? "مستحضر";
const pack = (ar, en) => {
  const m = (ar + " " + en).match(/(\d+)\s*(قرص|اقراص|كبسولة|كبسولات|مل|مجم|جم|كيس|اكياس|أمبول|امبول|tab|cap|ml|mg|g)\b/i);
  return m ? `${m[1]} ${m[2]}` : null;
};

const start = (await db.query(`select coalesce(max(nullif(regexp_replace(sku,'[^0-9]','','g'),'')::int),0) n from products where sku like 'PH-%'`)).rows[0].n;
const rows = [];
const sources = [];
let next = start;
for (const it of items) {
  if (!it.price || it.price <= 0 || !it.name_ar) continue;
  next += 1;
  const sku = `PH-${String(next).padStart(6, "0")}`;
  rows.push({ sku, name_ar: it.name_ar, name_en: it.name_en || it.name_ar, form: it.form || form(it.name_ar, it.name_en), unit: pack(it.name_ar, it.name_en) ?? it.name_ar, category: it.category || "أدوية", pack: pack(it.name_ar, it.name_en), raw: `${it.name_ar} ${it.name_en}`.trim(), price: it.price, page: it.page });
  sources.push(`| ${sku} | ${it.name_ar} | ${it.name_en} | ${Number(it.price).toFixed(2)} | https://adwya.org/medicines?page=${it.page} |`);
}

const ins = await db.query(`
  with src as (select * from jsonb_to_recordset($1::jsonb) as x(sku text, name_ar text, name_en text, form text, unit text, category text, pack text, raw text, price numeric))
  insert into products (sku, name_ar, name_en, form, unit, category, tax_rate, min_stock, active, pack_size, name_raw, name_ar_source)
  select sku, name_ar, name_en, form, unit, category, 0, 5, true, pack, raw, 'adwya-medicines' from src
  on conflict (org_id, sku) do nothing returning sku`, [JSON.stringify(rows)]);

const pr = await db.query(`
  with src as (select * from jsonb_to_recordset($1::jsonb) as x(sku text, price numeric))
  insert into product_prices (product_id, branch_id, price)
  select p.id, b.id, s.price from src s join products p on p.sku=s.sku cross join branches b where not b.is_test
  on conflict (product_id, branch_id) do update set price=excluded.price, updated_at=now()`, [JSON.stringify(rows)]);

const bt = await db.query(`
  insert into batches (product_id, branch_id, batch_no, expiry_date, qty_on_hand, cost, supplier, opening_stock)
  select p.id, b.id, 'OPENING', null, $1, 0, 'OPENING-STOCK', true
    from products p cross join branches b
   where p.active and not b.is_test
     and not exists (select 1 from batches x where x.product_id=p.id and x.branch_id=b.id and x.batch_no='OPENING')
  returning id, product_id, branch_id`, [QTY]);

const mv = await db.query(`
  insert into stock_movements (branch_id, product_id, batch_id, qty, kind, ref_type, created_by)
  select bt.branch_id, bt.product_id, bt.id, bt.qty_on_hand, 'receive', 'opening_stock',
         (select id from users where role='owner' order by created_at limit 1)
    from batches bt
   where bt.batch_no='OPENING'
     and not exists (select 1 from stock_movements m where m.batch_id=bt.id)`);

const stock = (await db.query(`
  select b.code, count(distinct bt.product_id) items, coalesce(sum(bt.qty_on_hand),0)::int units
    from branches b left join batches bt on bt.branch_id=b.id
   where not b.is_test group by b.code order by b.code`)).rows;
const totals = (await db.query(`select (select count(*) from products)::int products, (select count(*) from batches)::int batches,
  (select count(*) from product_prices)::int prices, (select count(distinct category) from products)::int categories,
  (select count(*) from stock_movements)::int movements`)).rows[0];
fs.writeFileSync("data/catalogue-sources-2026-12-25.md",
  `# Catalogue growth, 2026-12-25\n\nRead from the Egyptian drug directory at adwya.org/medicines, which lists each preparation with its\nindicative market price in EGP, its Arabic and Latin names, its pharmaceutical form and its group.\nThe package price used here is the first price on the card; a second, lower figure on the same card is\na cheaper equivalent the site offers, and it is not used. An item whose price could not be read is\nabsent rather than guessed.\n\n| code | item (ar) | item (en) | price EGP | source |\n| --- | --- | --- | --- | --- |\n${sources.join("\n")}\n`);
console.log(JSON.stringify({ products_added: ins.rowCount, prices: pr.rowCount, batches: bt.rowCount, movements: mv.rowCount, stock, totals }, null, 1));
await db.end();
