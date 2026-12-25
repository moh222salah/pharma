import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const r=await db.query(`select
 (select count(*)::int from customers where name like 'اختبار%' or name like 'عميل اختبار%' or name='نفس الرقم') test_customers,
 (select count(*)::int from points_ledger) ledger_rows,
 (select count(*)::int from sales s join users u on u.id=s.cashier_id where u.email like 'p0.%' or u.email like 'qa.%' or u.email like '%.test@%' or u.email like 'verify.%') test_sales,
 (select count(*)::int from returns r join sales s on s.id=r.sale_id join users u on u.id=s.cashier_id where u.email like 'p0.%') test_returns`);
console.log(JSON.stringify(r.rows[0]));
await db.end();
