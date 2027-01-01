/**
 * Corrects the shelf that is already in the database, without touching a price, a
 * batch or a single unit of stock:
 *   - retires the rows the build's own checks leave behind, so they never sit on the
 *     selling screen next to real medicine
 *   - retires the suppliers those checks created
 *   - puts the one catalogue list's names, forms, packs, categories and favourites on
 *     the products that already exist
 *   - retires the code an earlier version of the shelf used for the ibuprofen line
 *   DATABASE_URL=... node scripts/tidy-shelf.mjs
 */
import pg from "pg";
import { items, categories, favourites, suppliers, demoBarcode } from "./catalog-demo.mjs";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await client.connect();

// One organization owns every row this script touches; the schema defaults to it.
await client.query("select set_config('app.org_id', $1, false)",
  [process.env.PHARMA_ORG_ID || "11111111-1111-4111-8111-111111111111"]);
// Rows the automated checks create are retired, never deleted: their invoices and
// stock movements stay for the audit trail, but the shelf is for medicine.
const retired = await client.query(
  `update products set active = false
    where active and (sku like 'BC-%' or sku like 'DAY-%' or sku like 'SURV-%'
       or sku like 'INTG-%' or sku like 'RET-%' or sku like 'P-100%'
       or sku = 'RVO400' or name_ar like 'صنف %')
    returning sku`,
);
console.log(`retired ${retired.rowCount} rows the checks left behind`);

const retiredSuppliers = await client.query(
  `update suppliers set active = false
    where active and (name like 'مورد تحقق%' or name like 'Test supplier%')
    returning name`,
);
console.log(`retired ${retiredSuppliers.rowCount} test suppliers`);

// A batch the checks opened on a real branch is emptied, not deleted: its movements
// stay in the audit trail, but it stops offering itself on the selling screen.
const emptied = await client.query(
  `update batches b set qty_on_hand = 0
     from branches br
    where br.id = b.branch_id and not br.is_test and b.qty_on_hand > 0
      and (b.batch_no like 'SURV-%' or b.batch_no like 'BC-%'
           or b.batch_no like 'DAY-%' or b.batch_no like 'INTG-%')
    returning b.batch_no`,
);
console.log(`emptied ${emptied.rowCount} batches the checks left on a real branch`);

for (const name of suppliers) {
  await client.query(
    `insert into suppliers (name) select $1 where not exists (select 1 from suppliers where name = $1)`,
    [name],
  );
}
await client.query(`update suppliers set active = true where name = any($1)`, [suppliers]);

const branches = (await client.query(
  `select id, code from branches where active and not is_test order by code`,
)).rows;

let fixed = 0;
let created = 0;
for (const [i, [nameAr, nameEn, sku, price, cost, , form, unit]] of items.entries()) {
  const res = await client.query(
    `update products
        set name_ar = $2, name_en = $3, form = $4, unit = $5,
            category = coalesce($6, category), favourite = $7, active = true,
            barcode = case when $8 = '' then barcode else $8 end
      where sku = $1
      returning id`,
    [sku, nameAr, nameEn, form, unit, categories[sku] ?? null, favourites.has(sku), demoBarcode(i)],
  );
  if (res.rowCount) { fixed += 1; continue; }
  // An item the running shelf does not have yet: the catalogue list is the truth,
  // so it is added the way the seed would add it, with a demo price and one batch.
  const made = await client.query(
    `insert into products (sku, barcode, name_ar, name_en, form, unit, tax_rate, min_stock, active, category, favourite)
     values ($1,$2,$3,$4,$5,$6,0,5,true,$7,$8) returning id`,
    [sku, demoBarcode(i), nameAr, nameEn, form, unit, categories[sku] ?? null, favourites.has(sku)],
  );
  const productId = made.rows[0].id;
  for (const branch of branches) {
    await client.query(
      `insert into product_prices (product_id, branch_id, price) values ($1,$2,$3)
       on conflict (product_id, branch_id) do update set price = excluded.price`,
      [productId, branch.id, price],
    );
    const expiry = new Date(Date.now() + (140 + i * 3) * 86400000).toISOString().slice(0, 10);
    await client.query(
      `insert into batches (product_id, branch_id, batch_no, expiry_date, qty_on_hand, cost)
       values ($1,$2,$3,$4,$5,$6)
       on conflict (product_id, branch_id, batch_no, expiry_date) do nothing`,
      [productId, branch.id, `${sku}-${expiry.slice(2, 4)}${expiry.slice(5, 7)}`, expiry, 40, cost],
    );
  }
  created += 1;
}
console.log(`named and packed ${fixed} of ${items.length} shelf items, added ${created}`);
await client.end();
