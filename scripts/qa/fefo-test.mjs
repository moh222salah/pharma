/* FEFO across several batches, and two tills racing for the last units. */
import pg from "pg"; import fs from "node:fs";
const B="http://localhost:3100";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
// One organization owns every row this script touches; the schema defaults to it.
await db.query("select set_config('app.org_id', $1, false)",
  [process.env.PHARMA_ORG_ID || "11111111-1111-4111-8111-111111111111"]);
const out={};
let cookie="";
const req=async(path,opts={})=>{const res=await fetch(B+path,{...opts,headers:{"content-type":"application/json",...(cookie?{cookie}:{}),...(opts.headers||{})}});const s=res.headers.get("set-cookie");if(s)cookie=s.split(";")[0];const t=await res.text();let j;try{j=JSON.parse(t)}catch{j={raw:t.slice(0,120)}}return{status:res.status,json:j}};
await req("/api/auth/login",{method:"POST",body:JSON.stringify({email:"p0.cashier@pharma.local",password:process.env.P0_CASHIER_PASS})});
const cat=(await req("/api/bootstrap")).json;
const branch=cat.branch_id;
const product=cat.products.find(p=>p.stock>=3);
const prodId=product.id;
// three batches, one unit each, expiring in sequence
await db.query(`update batches set qty_on_hand = 0 where product_id=$1 and branch_id=$2`,[prodId,branch]);
const made=await db.query(`insert into batches (product_id, branch_id, batch_no, expiry_date, qty_on_hand, cost, supplier)
  values ($1,$2,'QA-FEFO-A',(now() at time zone 'Africa/Cairo')::date + 30, 1, 10, 'QA'),
         ($1,$2,'QA-FEFO-B',(now() at time zone 'Africa/Cairo')::date + 60, 1, 11, 'QA'),
         ($1,$2,'QA-FEFO-C',(now() at time zone 'Africa/Cairo')::date + 90, 1, 12, 'QA')
  on conflict do nothing returning id, batch_no, expiry_date`,[prodId,branch]);
const shift = cat.shift?.id ?? "9a9a9a9a-0000-4000-8000-00000000000a";
const saleBody=(cid,qty)=>({client_id:cid,branch_id:branch,shift_id:shift,shift_opening_cash:0,
  created_at:new Date().toISOString(),created_offline:false,
  lines:[{product_id:prodId,batch_id:null,qty,unit_price:product.price,tax_rate:product.tax_rate,line_total:product.price*qty,tax_amount:0}],
  payments:[{method:"cash",amount:product.price*qty}],subtotal:product.price*qty,discount:0,tax_total:0,
  total:product.price*qty,paid_total:product.price*qty,change_due:0});
// 1. a line that must split across all three batches
const split=await req("/api/sales",{method:"POST",body:JSON.stringify(saleBody("qa-fefo-split-"+Date.now(),3))});
const splitLine=await db.query(`select sl.id, sl.qty from sale_lines sl join sales s on s.id=sl.sale_id where s.client_id like 'qa-fefo-split-%' order by s.created_at desc limit 1`);
const allocs=splitLine.rows[0]? await db.query(`select b.batch_no, slb.quantity, slb.unit_cost::text from sale_line_batches slb join batches b on b.id=slb.batch_id where slb.sale_line_id=$1 order by b.expiry_date`,[splitLine.rows[0].id]):{rows:[]};
out.splitAcrossBatches={status:split.status, allocations:allocs.rows};
// 2. two tills racing for the last two units
await db.query(`update batches set qty_on_hand = 0 where product_id=$1 and branch_id=$2`,[prodId,branch]);
await db.query(`insert into batches (product_id, branch_id, batch_no, expiry_date, qty_on_hand, cost, supplier)
  values ($1,$2,'QA-RACE-1',(now() at time zone 'Africa/Cairo')::date + 20, 1, 9, 'QA'),
         ($1,$2,'QA-RACE-2',(now() at time zone 'Africa/Cairo')::date + 40, 1, 9, 'QA') on conflict do nothing`,[prodId,branch]);
const [a,b]=await Promise.all([
  req("/api/sales",{method:"POST",body:JSON.stringify(saleBody("qa-race-a-"+Date.now(),2))}),
  req("/api/sales",{method:"POST",body:JSON.stringify(saleBody("qa-race-b-"+Date.now(),2))}),
]);
const stock=await db.query(`select coalesce(sum(qty_on_hand),0)::int left from batches where product_id=$1 and branch_id=$2 and qty_on_hand>0`,[prodId,branch]);
const conflicts=await db.query(`select kind, detail->>'shortfall' shortfall from sync_conflicts where client_id like 'qa-race-%' and created_at > now() - interval '1 minute'`);
const neg=await db.query(`select count(*)::int n from batches where product_id=$1 and qty_on_hand < 0`,[prodId]);
out.race={statuses:[a.status,b.status], stockLeft:stock.rows[0].left, conflicts:conflicts.rows, negativeBatches:neg.rows[0].n};
console.log(JSON.stringify(out,null,1));
await db.end();
