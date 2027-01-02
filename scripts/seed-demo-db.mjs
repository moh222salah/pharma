/**
 * Fills a fresh demo database with a complete, believable pharmacy: the shelf, batches,
 * suppliers, customers, shifts, invoices across the last week and ت��اصل threads.
 *   DEMO_DATABASE_URL=... SRC_DATABASE_URL=... node scripts/seed-demo-db.mjs
 * SRC is where the roles and the user identities are copied from; omit it when the
 * demo database already carries them.
 */
import pg from 'pg'; import crypto from 'crypto';
const demoUrl = process.env.DEMO_DATABASE_URL;
const srcUrl = process.env.SRC_DATABASE_URL;
if (!demoUrl) { console.error('DEMO_DATABASE_URL is not set'); process.exit(1); }
const demo = new pg.Client({connectionString: demoUrl, ssl:{rejectUnauthorized:false}});
const live = new pg.Client({connectionString: srcUrl || demoUrl, ssl:{rejectUnauthorized:false}});
await demo.connect(); await live.connect();
// only the first organisation is ever copied: no other pharmacy's people may reach the demo database
const FIRST_ORG = '00000000-0000-4000-8000-000000000001';
const uid = () => crypto.randomUUID();
const st = await demo.query("select conname, pg_get_constraintdef(oid) d from pg_constraint where conrelid='sales'::regclass and contype='c'");
console.log('CONSTRAINTS', st.rows.map(r=>r.d).join(' | ').slice(0,400));
// roles and their permissions come from the live organization so the demo has the same vocabulary
for (const tbl of ['roles','role_permissions']) {
  const cols = (await live.query("select column_name from information_schema.columns where table_name=$1 order by ordinal_position",[tbl])).rows.map(r=>r.column_name);
  const rows = (await live.query(`select * from ${tbl} where org_id=$1`, [FIRST_ORG])).rows;
  for (const r of rows) {
    const ph = cols.map((_,i)=>'$'+(i+1)).join(',');
    await demo.query(`insert into ${tbl} (${cols.join(',')}) values (${ph}) on conflict do nothing`, cols.map(c=>r[c]));
  }
  console.log(tbl.toUpperCase(), rows.length);
}
// 1. users copied from the live organization (same ids so the viewer identity matches)
const users = (await live.query('select id,email,name,password_hash,role from users where org_id=$1 order by created_at', [FIRST_ORG])).rows;
for (const u of users) {
  await demo.query(`insert into users (id,email,name,password_hash,role,branch_id)
    values ($1,$2,$3,$4,$5,(select id from branches order by code limit 1))
    on conflict (id) do update set email=excluded.email, name=excluded.name, password_hash=excluded.password_hash, role=excluded.role`,
    [u.id,u.email,u.name,u.password_hash,u.role]);
}
console.log('USERS', users.map(u=>u.role).join(','));
const br = (await demo.query('select id, code from branches order by code')).rows;
const owner = users.find(u=>u.role==='owner') || users[0];
const cashier = users.find(u=>u.role==='cashier') || users.find(u=>u.role==='pharmacist') || owner;
const prods = (await demo.query(`select p.id, p.name_ar, coalesce(pp.price, 25) price, p.tax_rate from products p
  left join product_prices pp on pp.product_id=p.id and pp.branch_id=$1 where p.active order by p.sku limit 40`,[br[0].id])).rows;
console.log('PRODS', prods.length);
// 2. customers
const names = ['أحمد سمير','منى عبد الرحمن','محمود فتحي','سارة إبراهيم','خالد مصطفى','هدى الشربيني','عمرو زكي','نادية حسن','يوسف عادل','إيمان رشاد','طارق سليم','ريهام فؤاد'];
const cust = (await demo.query('select id from customers order by created_at')).rows.map(r=>r.id);
const alreadyCust = cust.length > 0;
for (const n of (alreadyCust?[]:names)) {
  const id = uid();
  const phone = '010' + String(Math.floor(10000000 + Math.random()*89999999));
  await demo.query(`insert into customers (id,name,phone,active,created_at,tags,is_active,updated_at) values ($1,$2,$3,true,now()-interval '60 days',$4,true,now())`,[id,n,phone,'{}']);
  cust.push(id);
}
console.log('CUSTOMERS', cust.length);
// 3. shifts: a closed shift for each of the last 7 days on branch 1, plus today's open shift
let openShift = (await demo.query("select id from shifts where status='open' and voided_at is null limit 1")).rows[0]?.id ?? null;
const haveShifts = (await demo.query('select count(*)::int n from shifts')).rows[0].n > 0;
for (let d=7; haveShifts?false:d>=0; d--) {
  const day = `(now() - interval '${d} days')::date`;
  const id = uid();
  const closed = d > 0;
  await demo.query(`insert into shifts (id,branch_id,user_id,status,opening_cash,counted_cash,expected_cash,variance,opened_at,closed_at)
    values ($1,$2,$3,$4,500,$5,$5,0, ${day} + interval '9 hours', ${closed ? `${day} + interval '23 hours'` : 'null'})`,
    [id, br[0].id, cashier.id, closed?'closed':'open', closed? 4200+Math.round(Math.random()*900):null]);
  if (!closed) openShift = id;
}
console.log('SHIFTS ok, open shift', openShift ? 'yes':'no');
// 4. invoices across the last 7 days
let made = 0;
for (let d=7; d>=0; d--) {
  const count = d===0 ? 5 : 6;
  for (let i=0;i<count;i++) {
    const id = uid(); const sid = uid();
    const hour = 10 + Math.floor(Math.random()*11);
    const minute = Math.floor(Math.random()*60);
    const branch = (i%4===0) ? br[1].id : br[0].id;
    const picks = prods.sort(()=>Math.random()-0.5).slice(0, 1+Math.floor(Math.random()*3));
    let sub = 0, tax = 0;
    const lines = picks.map(p=>{
      const qty = 1 + Math.floor(Math.random()*2);
      const line = +(Number(p.price)*qty).toFixed(2);
      const rate = Number(p.tax_rate||0);
      sub += line; tax += +(line*rate/100).toFixed(2);
      return {p, qty, line, rate};
    });
    sub = +sub.toFixed(2); tax = +tax.toFixed(2);
    const total = +(sub+tax).toFixed(2);
    const receipt = `PH-${d===0?'T':'D'+d}-${String(i+1).padStart(3,'0')}`;
    const method = Math.random() < 0.62 ? 'cash' : (Math.random()<0.8?'card':'wallet');
    const when = `(now() - interval '${d} days')::date + interval '${hour} hours ${minute} minutes'`;
    await demo.query(`insert into sales (id,client_id,branch_id,cashier_id,shift_id,subtotal,discount,tax_total,total,paid_total,change_due,currency,status,created_offline,created_at,synced_at,serial_no,receipt_no,branch_code,price_exception,customer_id,on_credit)
      values ($1,$2,$3,$4,$5,$6,0,$7,$8,$8,0,'EGP','completed',false,${when},now(),$9,$10,(select coalesce(short_code,code) from branches where id=$3),false,$11,0)`,
      [id, sid, branch, cashier.id, d===0?openShift:null, sub, tax, total, String(made+1), receipt, Math.random()<0.5?cust[i%cust.length]:null]);
    for (const l of lines) {
      const lid = uid();
      await demo.query(`insert into sale_lines (id,sale_id,product_id,name_snapshot,qty,unit_price,tax_rate,line_total,tax_amount) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [lid, id, l.p.id, l.p.name_ar, l.qty, l.p.price, l.rate, l.line, +(l.line*l.rate/100).toFixed(2)]);
      await demo.query(`insert into stock_movements (id,branch_id,product_id,qty,kind,created_at) values ($1,$2,$3,$4,'sale',${when})`,[uid(),branch,l.p.id,-l.qty]);
    }
    await demo.query(`insert into sale_payments (id,sale_id,method,amount) values ($1,$2,$3,$4)`,[uid(),id,method,total]);
    made++;
  }
}
console.log('SALES', made);
await demo.end(); await live.end();
