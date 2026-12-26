import pg from "/tmp/pharma/node_modules/pg/lib/index.js";
import { readFileSync } from "node:fs";
const QA=readFileSync("/tmp/pharma-qa-url","utf8").trim();
const db=new pg.Client({connectionString:QA.replace("&channel_binding=require","").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const owner=readFileSync('/tmp/tok-qa-owner','utf8').trim();
const cashier=readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const B='http://localhost:3100';
const call=async(path,body,token)=>{const r=await fetch(B+path,{method:'POST',headers:{'Content-Type':'application/json',cookie:`pharma_session=${token}`},body:JSON.stringify(body)}); let j=null; try{j=await r.json();}catch{} return {status:r.status, body:j};};
// a product with stock at فرع الجيزة, and one expired batch made for the test in QA only
const row=(await db.query(`select b.id, b.product_id, b.branch_id, b.qty_on_hand, p.name_ar, coalesce((select pp.price from product_prices pp where pp.product_id=p.id and pp.branch_id=b.branch_id limit 1), 10) as price
  from batches b join products p on p.id=b.product_id
  where b.branch_id='dd7bab47-779d-4575-9c58-cf0ddd4d1946' and b.qty_on_hand > 5 limit 1`)).rows[0];
console.log('product', row.name_ar, row.product_id, 'valid batch', row.id);
const ins=await db.query(`insert into batches (product_id, branch_id, batch_no, qty_on_hand, expiry_date, received_at)
  values ($1,$2,'QA-EXPIRED-1',10,(now() at time zone 'Africa/Cairo')::date - 30, now()) returning id`,[row.product_id,row.branch_id]);
const expiredId=ins.rows[0].id;
// an open shift for the owner at that branch
await db.query(`update shifts set status='closed', closed_at=now() where status='open' and branch_id=$1`,[row.branch_id]);
const shifts=await db.query(`insert into shifts (branch_id, user_id, status, opening_cash) select $1, id, 'open', 0 from users where email in ('moh222salah@gmail.com','cashier1@pharma.com') returning id`,[row.branch_id]);
const line=(batchId)=>({branch_id:row.branch_id, client_id:'qa-batch-test-'+Date.now(), client_created_at:new Date().toISOString(),
  lines:[{product_id:row.product_id, batch_id:batchId, qty:1, unit_price:Number(row.price), line_total:Number(row.price)}],
  payments:[{method:'cash', amount:Number(row.price)}], discount:0, invoice_discount:0});
const shiftFor=async(email)=>(await db.query(`select id from shifts where status='open' and branch_id=$1 and user_id=(select id from users where email=$2) limit 1`,[row.branch_id,email])).rows[0]?.id;
const ownerShift=await shiftFor('moh222salah@gmail.com'); const cashierShift=await shiftFor('cashier1@pharma.com');
console.log('shifts', ownerShift, cashierShift);
const withShift=(o,id)=>({...o, shift_id:id});
const r1=await call('/api/sales', withShift(line(expiredId),ownerShift), owner);
console.log('OWNER + expired batch  →', r1.status, JSON.stringify(r1.body).slice(0,120));
const r2=await call('/api/sales', withShift(line(row.id),cashierShift), cashier);
console.log('CASHIER + named batch  →', r2.status, JSON.stringify(r2.body).slice(0,120));
const r3=await call('/api/sales', withShift(line(null),cashierShift), cashier);
console.log('CASHIER + FEFO         →', r3.status, JSON.stringify(r3.body).slice(0,80));
const r4=await call('/api/sales', withShift(line(row.id),ownerShift), owner);
console.log('OWNER + valid batch    →', r4.status, JSON.stringify(r4.body).slice(0,80));
await db.query(`delete from batches where id=$1`,[expiredId]);
await db.query(`update shifts set status='closed', closed_at=now() where id = any($1::uuid[])`,[shifts.rows.map(r=>r.id)]);
await db.end();
