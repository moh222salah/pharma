/* The last pass: no test account stays on the live database. */
import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
await db.query("begin");
const tryDel = async (sql) => { await db.query("savepoint s"); try { await db.query(sql); await db.query("release savepoint s"); } catch { await db.query("rollback to savepoint s"); } };
const testUsers = `select id from users where email like 'p0.%' or email like 'qa.%' or email like '%.test@%' or email like 'verify.%'`;
await tryDel(`delete from print_jobs where created_by in (${testUsers}) or printed_by in (${testUsers})`);
await tryDel(`delete from audit_log where actor_id in (${testUsers})`);
await tryDel(`delete from cash_movements where created_by in (${testUsers})`);
await tryDel(`delete from shifts where user_id in (${testUsers})`);
await tryDel(`delete from users where id in (${testUsers})`);
await db.query("commit");
const after = await db.query(`select
  (select count(*)::int from users) users,
  (select count(*)::int from products) products,
  (select count(*)::int from batches) batches,
  (select count(*)::int from stock_movements) movements,
  (select count(*)::int from sales) sales,
  (select count(*)::int from customers) customers,
  (select count(*)::int from points_ledger) ledger,
  (select coalesce(sum(receipt_seq),0)::int from branch_counters) seq,
  (select string_agg(email, ', ' order by email) from users) who`);
console.log(JSON.stringify(after.rows[0]));
await db.end();
