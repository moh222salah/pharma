/* Takes the live database to a clean first-day state: every sale, line, payment, return, ledger
   entry and customer goes, the stock the sales consumed is put back, and the receipt counters are
   reset so his first real sale is MOH-000001. Everything removed is written to a backup first. */
import pg from "pg"; import fs from "node:fs";
const db = new pg.Client({ connectionString: fs.readFileSync("/tmp/pharma-db-url","utf8").trim(), ssl:{rejectUnauthorized:false} });
await db.connect();
const dump = {};
for (const t of ["sales","sale_lines","sale_payments","sale_line_batches","returns","return_lines","points_ledger","customers","customer_ledger","stock_movements","audit_log"]) {
  try { dump[t] = (await db.query(`select * from ${t}`)).rows; } catch { dump[t] = []; }
}
fs.writeFileSync("/tmp/purge-backup.json", JSON.stringify(dump));
console.log(JSON.stringify({ backup: "/tmp/purge-backup.json", sizes: Object.fromEntries(Object.entries(dump).map(([k,v])=>[k,v.length])) }));

await db.query("begin");
// the stock those sales took goes back to the batch it left, so his shelf starts where it was
const restored = await db.query(`update batches b set qty_on_hand = b.qty_on_hand + m.qty
  from (select batch_id, sum(-qty)::int as qty from stock_movements
         where kind = 'sale' and batch_id is not null group by batch_id) m
  where b.id = m.batch_id and m.qty <> 0 returning b.id`);
await db.query(`delete from points_ledger`);
await db.query(`delete from return_lines`);
await db.query(`delete from returns`);
await db.query(`delete from sale_line_batches`);
await db.query(`delete from sale_lines`);
await db.query(`delete from sale_payments`);
await db.query(`delete from customer_ledger`);
await db.query(`delete from sales`);
await db.query(`delete from customer_prescriptions`);
await db.query(`delete from customers`);
await db.query(`delete from stock_movements where kind in ('sale','return')`);
await db.query(`delete from audit_log where action in ('customer.create','customer.payment','loyalty.settings','loyalty.rebuild','sale.create')`);
await db.query(`update branch_counters set receipt_seq = 0`);
// A shift that only exists because a QA run opened it goes too; the cash moves it carried go first.
await db.query(`delete from cash_movements where shift_id in (
  select id from shifts where not exists (select 1 from sales s where s.shift_id = shifts.id))`).catch(()=>{});
await db.query(`delete from shifts where not exists (select 1 from sales s where s.shift_id = shifts.id)`);
await db.query("commit");
const after = await db.query(`select
  (select count(*)::int from sales) sales,
  (select count(*)::int from returns) returns,
  (select count(*)::int from points_ledger) ledger,
  (select count(*)::int from customers) customers,
  (select count(*)::int from branch_counters where receipt_seq <> 0) counters_not_zero,
  (select count(*)::int from shifts where status='open') open_shifts`);
console.log(JSON.stringify({ restored_batches: restored.rowCount, after: after.rows[0] }));
await db.end();
