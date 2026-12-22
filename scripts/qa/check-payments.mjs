import pg from "pg";
const c = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
const day = new Date().toISOString().slice(0, 10);
console.log("day", day);
const r = await c.query(`
  select br.code, br.is_test, sp.method, sum(sp.amount)::text amount
    from sale_payments sp join sales s on s.id = sp.sale_id join branches br on br.id = s.branch_id
   where s.created_at::date = $1::date and s.status <> 'void'
   group by br.code, br.is_test, sp.method order by br.code, sp.method`, [day]);
for (const x of r.rows) console.log(x.code, x.is_test ? "TEST" : "real", x.method, x.amount);
const t = await c.query(`
  select coalesce(sum(s.total),0)::text total, count(*)::int n
    from sales s join branches br on br.id = s.branch_id
   where s.created_at::date = $1::date and s.status <> 'void' and not br.is_test`, [day]);
console.log("real branches total", JSON.stringify(t.rows[0]));
const top = await c.query(`
  select p.name_ar, sum(sl.qty)::int qty, sum(sl.line_total)::text total
    from sale_lines sl join sales s on s.id = sl.sale_id join products p on p.id = sl.product_id
    join branches br on br.id = s.branch_id
   where s.created_at::date = $1::date and s.status <> 'void' and not br.is_test
   group by p.name_ar order by qty desc limit 6`, [day]);
for (const x of top.rows) console.log("top", x.qty, x.total, x.name_ar);
await c.end();
