import pg from "pg";
const c = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
const r = await c.query(`select name, phone from customers order by name limit 70`);
console.log(r.rows.map(x => x.name).join(" | "));
console.log("columns:", (await c.query(`select column_name from information_schema.columns where table_name='customers'`)).rows.map(x=>x.column_name).join(","));
await c.end();
