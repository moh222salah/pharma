/* Removes the synthetic catalogue: every product that is not one of the 396 registry items, every
   seeded batch (their costs were invented), the movements that referred to them, and the test
   accounts. Products keep their real names and prices; the shelf starts with no stock because no
   real stock has been received yet. */
import pg from "pg"; import fs from "node:fs";
const db = new pg.Client({ connectionString: fs.readFileSync("/tmp/pharma-db-url","utf8").trim(), ssl:{rejectUnauthorized:false} });
await db.connect();
const backup = {
  products: (await db.query(`select * from products where sku not like 'PH-%'`)).rows,
  batches: (await db.query(`select * from batches`)).rows,
  movements: (await db.query(`select * from stock_movements`)).rows,
  users: (await db.query(`select id, email, role from users where email like 'p0.%' or email like 'qa.%' or email like '%.test@%' or email like 'verify.%'`)).rows,
};
fs.writeFileSync("/tmp/purge-seed-backup.json", JSON.stringify(backup));
await db.query("begin");
await db.query(`delete from stock_movements`);
await db.query(`delete from sale_line_batches`);
await db.query(`delete from batches`);
// everything that pointed at a synthetic product goes first: transfers, purchases, labels
const tryDel = async (sql) => {
  await db.query("savepoint s");
  try { await db.query(sql); await db.query("release savepoint s"); }
  catch { await db.query("rollback to savepoint s"); }
};
for (const t of ["transfer_lines","purchase_lines","label_prints","product_barcodes"]) {
  await tryDel(`delete from ${t} where product_id in (select id from products where sku not like 'PH-%')`);
}
await tryDel(`delete from transfers where not exists (select 1 from transfer_lines tl where tl.transfer_id = transfers.id)`);
await tryDel(`delete from purchases where not exists (select 1 from purchase_lines pl where pl.purchase_id = purchases.id)`);
await db.query(`delete from product_prices where product_id in (select id from products where sku not like 'PH-%')`);
await db.query(`delete from products where sku not like 'PH-%'`);
// rows the test accounts created go with them
await tryDel(`delete from print_jobs`);
await tryDel(`delete from audit_log where actor_id in (select id from users where email like 'p0.%' or email like 'qa.%' or email like '%.test@%' or email like 'verify.%')`);
await tryDel(`delete from cash_movements where created_by in (select id from users where email like 'p0.%' or email like 'qa.%' or email like '%.test@%' or email like 'verify.%')`);
await tryDel(`delete from shifts where user_id in (select id from users where email like 'p0.%' or email like 'qa.%' or email like '%.test@%' or email like 'verify.%')`);
await tryDel(`update sales set cashier_id = null where cashier_id in (select id from users where email like 'p0.%' or email like 'qa.%' or email like '%.test@%' or email like 'verify.%')`);
// test accounts, keeping one cashier for this run's verification (removed in the final pass)
await db.query(`delete from users where (email like 'p0.%' or email like 'qa.%' or email like '%.test@%' or email like 'verify.%') and email <> 'p0.cashier@pharma.local'`);
await db.query("commit");
const after = await db.query(`select
  (select count(*)::int from products) products,
  (select count(*)::int from products where sku like 'PH-%') registry,
  (select count(*)::int from batches) batches,
  (select count(*)::int from stock_movements) movements,
  (select count(*)::int from users) users`);
console.log(JSON.stringify({ backup: "/tmp/purge-seed-backup.json", removed: { products: backup.products.length, batches: backup.batches.length, movements: backup.movements.length, users: backup.users.length }, after: after.rows[0] }));
await db.end();
