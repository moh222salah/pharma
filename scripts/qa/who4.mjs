import pg from "pg";
const c = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
const r = await c.query(`select status, count(*)::int n from transfers group by status`);
console.log(JSON.stringify(r.rows));
console.log((await c.query(`select column_name from information_schema.columns where table_name='transfers'`)).rows.map(x=>x.column_name).join(","));
await c.end();
