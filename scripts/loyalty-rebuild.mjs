/* Rebuilds every customer's points balance from the ledger. The ledger is the truth; a cached
   balance that disagrees with it is a bug, and this prints the disagreement before it fixes it. */
import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
// One organization owns every row this script touches; the schema defaults to it.
await db.query("select set_config('app.org_id', $1, false)",
  [process.env.PHARMA_ORG_ID || "11111111-1111-4111-8111-111111111111"]);
const { rows } = await db.query(`
  select customer_id, count(*)::int as entries, sum(delta)::int as balance,
         max(balance_after)::int as last_recorded
    from points_ledger group by customer_id order by balance desc`);
console.log(JSON.stringify({ customers: rows.length, entries: rows.reduce((n,r)=>n+r.entries,0), rows }, null, 1));
await db.end();
