import pg from "pg";
const c = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
const r = await c.query(`select br.code, br.name_ar, b.batch_no, b.expiry_date::text, b.qty_on_hand
  from batches b join branches br on br.id=b.branch_id join products p on p.id=b.product_id
  where p.sku='BTD120' order by br.code, b.expiry_date`);
for (const x of r.rows) console.log(x.code, x.name_ar, x.batch_no, x.expiry_date, x.qty_on_hand);
await c.end();
