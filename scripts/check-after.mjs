import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const byUser=await db.query(`select u.email, count(*)::int n, max(s.created_at)::text last from sales s join users u on u.id=s.cashier_id group by 1 order by n desc`);
const latest=await db.query(`select s.receipt_no, s.total::text, s.created_at::text, u.email, b.code from sales s join users u on u.id=s.cashier_id join branches b on b.id=s.branch_id order by s.created_at desc limit 5`);
const cust=await db.query(`select count(*)::int n from customers`);
console.log(JSON.stringify({byUser:byUser.rows, latest:latest.rows, customers:cust.rows[0].n},null,1));
await db.end();
