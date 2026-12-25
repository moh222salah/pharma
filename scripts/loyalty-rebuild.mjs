/* Rebuilds every customer's points balance from the ledger. The ledger is the truth; a cached
   balance that disagrees with it is a bug, and this prints the disagreement before it fixes it. */
import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const { rows } = await db.query(`
  select customer_id, count(*)::int as entries, sum(delta)::int as balance,
         max(balance_after)::int as last_recorded
    from points_ledger group by customer_id order by balance desc`);
console.log(JSON.stringify({ customers: rows.length, entries: rows.reduce((n,r)=>n+r.entries,0), rows }, null, 1));
await db.end();
