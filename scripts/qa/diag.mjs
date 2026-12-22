import pg from "pg";
const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();
const q = async (label, sql) => { const r = await c.query(sql); console.log(label, JSON.stringify(r.rows)); };
await q("cairo-day", `select count(*)::int as sales, sum(s.total)::text as total
  from sales s where (s.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
   and s.status <> 'void' and not exists (select 1 from branches tb where tb.id=s.branch_id and tb.is_test)`);
await q("utc-day", `select count(*)::int as sales, sum(s.total)::text as total
  from sales s where s.created_at::date = current_date
   and s.status <> 'void' and not exists (select 1 from branches tb where tb.id=s.branch_id and tb.is_test)`);
await q("dashboard-shape", `select count(*)::int as rows_counted, count(distinct s.id)::int as real_sales, sum(s.total)::text as total
  from sales s left join sale_payments sp on sp.sale_id = s.id
  where (s.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
   and s.status <> 'void' and not exists (select 1 from branches tb where tb.id=s.branch_id and tb.is_test)`);
await q("split-payments", `select s.serial_no, count(sp.id)::int as pays from sales s left join sale_payments sp on sp.sale_id=s.id
  where (s.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date and s.status<>'void'
  group by s.serial_no having count(sp.id) > 1 order by 2 desc limit 10`);
await q("statuses", `select s.status, count(*)::int from sales s
  where (s.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date group by 1`);
await q("returns-cairo", `select count(*)::int as n, coalesce(sum(r.total),0)::text as total from returns r
  join branches b on b.id=r.branch_id and not b.is_test
  where r.voided_at is null and (r.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date`);
await q("returns-utc", `select count(*)::int as n, coalesce(sum(r.total),0)::text as total from returns r
  join branches b on b.id=r.branch_id and not b.is_test
  where r.voided_at is null and r.created_at::date = current_date`);
await q("server-tz", `show timezone`);
await q("now", `select now()::text as now, (now() at time zone 'Africa/Cairo')::date::text as cairo_day`);
await c.end();
