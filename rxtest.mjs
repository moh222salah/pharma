import pg from "/tmp/pharma/node_modules/pg/lib/index.js";
import { readFileSync } from "node:fs";
const QA=readFileSync("/tmp/pharma-qa-url","utf8").trim();
const db=new pg.Client({connectionString:QA.replace("&channel_binding=require","").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const owner=readFileSync('/tmp/tok-qa-owner','utf8').trim();
const cashier=readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const B='http://localhost:3100';
const call=async(body,token)=>{const r=await fetch(B+'/api/sales',{method:'POST',headers:{'Content-Type':'application/json',cookie:`pharma_session=${token}`},body:JSON.stringify(body)}); let j=null; try{j=await r.json();}catch{} return {status:r.status, body:j};};
const row=(await db.query(`select b.id, b.product_id, b.branch_id, coalesce((select pp.price from product_prices pp where pp.product_id=b.product_id and pp.branch_id=b.branch_id limit 1),10) price
  from batches b where b.branch_id='dd7bab47-779d-4575-9c58-cf0ddd4d1946' and b.qty_on_hand>5 limit 1`)).rows[0];
await db.query(`insert into shifts (branch_id, user_id, status, opening_cash) select $1, id, 'open', 0 from users where email in ('moh222salah@gmail.com','cashier1@pharma.com') and id not in (select user_id from shifts where status='open')`,[row.branch_id]);
const shifts={rows:[]};
const shiftOf=async(email)=>(await db.query(`select id from shifts where status='open' and branch_id=$1 and user_id=(select id from users where email=$2) limit 1`,[row.branch_id,email])).rows[0].id;
const oS=await shiftOf('moh222salah@gmail.com'), cS=await shiftOf('cashier1@pharma.com');
const body=(shift,rx)=>({branch_id:row.branch_id, shift_id:shift, client_id:'qa-rx-'+Date.now()+Math.random().toString(16).slice(2,6), client_created_at:new Date().toISOString(),
  lines:[{product_id:row.product_id, batch_id:null, qty:1, unit_price:Number(row.price), line_total:Number(row.price)}],
  payments:[{method:'cash', amount:Number(row.price)}], discount:0, invoice_discount:0, prescription_no:rx, doctor_name:rx?'د. تجربة':null});
const a=await call(body(cS,'RX-QA-1'), cashier); console.log('CASHIER + prescription →', a.status, JSON.stringify(a.body).slice(0,100));
const b2=await call(body(cS,null), cashier); console.log('CASHIER no prescription →', b2.status, JSON.stringify(b2.body).slice(0,60));
const c2=await call(body(oS,'RX-QA-2'), owner); console.log('OWNER + prescription →', c2.status, JSON.stringify(c2.body).slice(0,80));
const saved=await db.query(`select serial_no, prescription_no, doctor_name from sales where prescription_no is not null order by created_at desc limit 2`);
console.log('saved rx rows', JSON.stringify(saved.rows));
await db.query(`update shifts set status='closed', closed_at=now() where id = any($1::uuid[])`,[shifts.rows.map(r=>r.id)]);
await db.end();
