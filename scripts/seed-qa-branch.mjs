/**
 * The test branch is where the suite sells, so it needs a price and a shelf for every
 * active item. Without this, a till run against فرع التجارب sees a catalogue priced at
 * zero and nothing sellable, and a green suite turns into a pile of empty-cart failures.
 *
 * Prices are copied from the first real branch when the item has none, and one batch of
 * 100 units is opened for any item with nothing on the shelf, and an emptied seed batch
 * is refilled rather than colliding with itself, so the script is safe to run again.
 */
import { Client } from "pg";
import { readFileSync } from "node:fs";

const url = process.env.DATABASE_URL || readFileSync("/tmp/pharma-db-url", "utf8").trim();
const c = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await c.connect();

// One organization owns every row this script touches; the schema defaults to it.
await c.query("select set_config('app.org_id', $1, false)",
  [process.env.PHARMA_ORG_ID || "11111111-1111-4111-8111-111111111111"]);
const qa = await c.query("select id from branches where is_test order by code limit 1");
const qaId = qa.rows[0]?.id;
if (!qaId) {
  console.log("no test branch; nothing to do");
  await c.end();
  process.exit(0);
}
const real = await c.query("select id from branches where not is_test and active order by code limit 1");
const realId = real.rows[0]?.id ?? null;

const prices = await c.query(
  `insert into product_prices (product_id, branch_id, price)
   select p.id, $1, coalesce((select price from product_prices x where x.product_id = p.id and x.branch_id = $2), 20)
     from products p where p.active
    and not exists (select 1 from product_prices y where y.product_id = p.id and y.branch_id = $1)
   returning product_id`,
  [qaId, realId],
);

const batches = await c.query(
  `insert into batches (branch_id, product_id, batch_no, expiry_date, qty_on_hand, cost)
   select $1, p.id, 'QA-SEED-' || left(p.id::text, 6), '2028-12-31', 100,
          coalesce((select cost from batches z where z.product_id = p.id and z.branch_id = $2 and z.cost is not null limit 1), 10)
     from products p where p.active
    and not exists (select 1 from batches b where b.product_id = p.id and b.branch_id = $1 and b.qty_on_hand > 0)
   on conflict (product_id, branch_id, batch_no, expiry_date)
   do update set qty_on_hand = excluded.qty_on_hand where batches.qty_on_hand = 0
   returning id`,
  [qaId, realId],
);

console.log(`test branch: ${prices.rowCount} prices, ${batches.rowCount} batches`);
await c.end();
