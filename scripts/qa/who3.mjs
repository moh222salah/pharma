import pg from "pg";
const c = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
const r = await c.query(`select cu.name, cu.phone, cu.active,
  coalesce((select sum(case when l.kind='charge' then l.amount else -l.amount end) from customer_ledger l where l.customer_id=cu.id),0)::text bal
  from customers cu order by cu.created_at`);
for (const x of r.rows) console.log(x.active ? "A" : "r", JSON.stringify(x.name), x.phone, x.bal);
await c.end();
