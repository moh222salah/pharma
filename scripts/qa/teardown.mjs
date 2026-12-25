/* Removes everything the QA scripts created on a live database, and nothing else.
   Scope: sales whose cashier is one of the p0 test accounts or whose client id carries a QA
   prefix, plus the customers and ledger rows those runs created. The owner's own till account
   (admin@) is never touched. Run with --dry to only report. */
import pg from "pg"; import fs from "node:fs";
const dry = process.argv.includes("--dry");
const db = new pg.Client({ connectionString: fs.readFileSync("/tmp/pharma-db-url","utf8").trim(), ssl:{rejectUnauthorized:false} });
await db.connect();

const QA_PREFIX = ["loyal-%", "dup-%", "ret-%", "r-%", "flow-%"];
const qaUsers = `select id from users where email like 'p0.%@pharma.local' or email like 'qa.%@pharma.local' or email like '%.test@pharma.local' or email like 'verify.%@pharma.local'`;
const qaSales = `select id from sales where cashier_id in (${qaUsers}) or client_id like any(array['${QA_PREFIX.join("','")}'])`;
const qaCustomers = `select id from customers where name like 'اختبار%' or name like 'عميل اختبار%' or name = 'نفس الرقم' or phone in (select phone from customers where name like 'اختبار%')`;

const before = {
  sales: (await db.query(`select count(*)::int n from sales where id in (${qaSales})`)).rows[0].n,
  lines: (await db.query(`select count(*)::int n from sale_lines where sale_id in (${qaSales})`)).rows[0].n,
  payments: (await db.query(`select count(*)::int n from sale_payments where sale_id in (${qaSales})`)).rows[0].n,
  returns: (await db.query(`select count(*)::int n from returns where sale_id in (${qaSales})`)).rows[0].n,
  ledger: (await db.query(`select count(*)::int n from points_ledger where customer_id in (${qaCustomers}) or sale_id in (${qaSales})`)).rows[0].n,
  customers: (await db.query(`select count(*)::int n from customers where id in (${qaCustomers})`)).rows[0].n,
  ownerSales: (await db.query(`select count(*)::int n from sales s join users u on u.id=s.cashier_id where u.email not like 'p0.%@pharma.local' and u.email not like 'qa.%@pharma.local' and u.email not like '%.test@pharma.local' and u.email not like 'verify.%@pharma.local'`)).rows[0].n,
};
if (dry) { console.log(JSON.stringify({ dry: true, would: before }, null, 1)); await db.end(); process.exit(0); }

const have = new Set((await db.query(
  `select table_name from information_schema.tables where table_schema='public'`)).rows.map((r) => r.table_name));
const del = async (sql) => { if (!sql) return; await db.query(sql); };
await db.query("begin");
await del(`delete from points_ledger where customer_id in (${qaCustomers}) or sale_id in (${qaSales})`);
if (have.has("return_lines")) await del(`delete from return_lines where return_id in (select id from returns where sale_id in (${qaSales}))`);
if (have.has("returns")) await del(`delete from returns where sale_id in (${qaSales})`);
if (have.has("sale_line_batches")) await del(`delete from sale_line_batches where sale_line_id in (select id from sale_lines where sale_id in (${qaSales}))`);
await del(`delete from sale_lines where sale_id in (${qaSales})`);
await del(`delete from sale_payments where sale_id in (${qaSales})`);
if (have.has("sync_conflicts")) await del(`delete from sync_conflicts where client_id in (select client_id from sales where id in (${qaSales}))`);
if (have.has("customer_ledger")) await del(`delete from customer_ledger where sale_id in (${qaSales})`);
await del(`delete from sales where id in (${qaSales})`);
if (have.has("customer_ledger")) await del(`delete from customer_ledger where customer_id in (${qaCustomers})`);
if (have.has("customer_prescriptions")) await del(`delete from customer_prescriptions where customer_id in (${qaCustomers})`);
await del(`delete from customers where id in (${qaCustomers})`);
if (have.has("audit_log")) await del(`delete from audit_log where action in ('customer.create','customer.payment','loyalty.settings','loyalty.rebuild')
                and actor_id in (${qaUsers})`);
// counters follow what is actually on the shelf: the next receipt continues from the highest
await del(`update branch_counters c set receipt_seq = coalesce((
  select max(nullif(regexp_replace(s.receipt_no,'\\D','','g'),'')::bigint) from sales s where s.branch_id = c.branch_id),0)`);
await db.query("commit");

const after = {
  qaSalesLeft: (await db.query(`select count(*)::int n from sales where cashier_id in (${qaUsers}) or client_id like any(array['${QA_PREFIX.join("','")}'])`)).rows[0].n,
  qaCustomersLeft: (await db.query(`select count(*)::int n from customers where name like 'اختبار%' or name like 'عميل اختبار%' or name = 'نفس الرقم'`)).rows[0].n,
  qaLedgerLeft: (await db.query(`select count(*)::int n from points_ledger`)).rows[0].n,
  ownerSalesKept: (await db.query(`select count(*)::int n from sales s join users u on u.id=s.cashier_id where u.email not like 'p0.%@pharma.local' and u.email not like 'qa.%@pharma.local' and u.email not like '%.test@pharma.local' and u.email not like 'verify.%@pharma.local'`)).rows[0].n,
  counters: (await db.query(`select b.code, c.receipt_seq::text from branch_counters c join branches b on b.id=c.branch_id order by b.code`)).rows,
};
console.log(JSON.stringify({ removed: before, after }, null, 1));
await db.end();
