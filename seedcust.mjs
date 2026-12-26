import pg from "/tmp/pharma/node_modules/pg/lib/index.js";
import { readFileSync } from "node:fs";
const QA=readFileSync("/tmp/pharma-qa-url","utf8").trim();
const db=new pg.Client({connectionString:QA.replace("&channel_binding=require","").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const names=[["منى عبد الرحمن","01001234567"],["أحمد سيد","01112223344"],["هدى مصطفى","01223334455"],["كريم فؤاد","01005556677"],["سلمى حسن","01118889900"],["ياسر عبد الله",null]];
const ids=[];
for (const [name,phone] of names) {
  const r=await db.query(`insert into customers (name, phone, notes, active) values ($1,$2,'QA',$3) returning id`,[name,phone,true]);
  ids.push(r.rows[0].id);
}
// attach a few existing sales so invoices and last visit are real
const sales=await db.query(`select id from sales order by created_at desc limit 5`);
for (let i=0;i<sales.rows.length;i++) await db.query(`update sales set customer_id=$1 where id=$2`,[ids[i%ids.length],sales.rows[i].id]);
await db.query(`insert into customer_ledger (customer_id, kind, amount, note) values ($1,'charge',420,'QA'),($2,'charge',185.5,'QA'),($3,'charge',90,'QA')`,[ids[0],ids[1],ids[2]]).catch(async e=>{console.log('ledger insert failed', e.message);});
const c=await db.query(`select count(*)::int n from customers where notes='QA'`);
console.log('QA customers', c.rows[0].n);
await db.end();
