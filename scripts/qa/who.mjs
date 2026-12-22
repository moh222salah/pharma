import pg from "pg";
const c = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
for (const r of (await c.query(`select u.name, u.role, u.email, b.code, b.is_test from users u left join branches b on b.id=u.branch_id order by u.name`)).rows)
  console.log(r.name, "|", r.role, "|", r.email, "|", r.code, r.is_test ? "TEST" : "");
const t = await c.query(`select count(*)::int n, coalesce(sum(r.total),0)::text s from returns r join branches b on b.id=r.branch_id and not b.is_test`);
console.log("real-branch returns:", JSON.stringify(t.rows[0]));
const d = await c.query(`select count(*)::int n, coalesce(sum(r.total),0)::text s from returns r join branches b on b.id=r.branch_id and not b.is_test where r.created_at::date = current_date`);
console.log("today:", JSON.stringify(d.rows[0]));
await c.end();
