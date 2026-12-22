import pg from "pg";
const c=new pg.Client({connectionString:process.env.DATABASE_URL}); await c.connect();
const r=await c.query(`select extract(hour from s.created_at at time zone 'Africa/Cairo')::int as hour,
  count(*)::int as n, sum(s.total)::text as total
  from sales s where (s.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
   and s.status <> 'void' and not exists (select 1 from branches tb where tb.id=s.branch_id and tb.is_test)
  group by 1 order by 1`);
console.log(JSON.stringify(r.rows));
const tot=await c.query(`select count(*)::int n, sum(s.total)::text t from sales s
  where (s.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
   and s.status<>'void' and not exists (select 1 from branches tb where tb.id=s.branch_id and tb.is_test)`);
console.log("total", JSON.stringify(tot.rows));
await c.end();
