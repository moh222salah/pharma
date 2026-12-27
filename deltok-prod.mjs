import pg from "/tmp/pharma/node_modules/pg/lib/index.js";
import { readFileSync } from "node:fs";
const db = new pg.Client({ connectionString: readFileSync("/tmp/pharma-db-url","utf8").replace("&channel_binding=require","").trim(), ssl:{rejectUnauthorized:false} });
await db.connect();
const hash = readFileSync("/tmp/tok-prod-hash","utf8").trim();
const r = await db.query(`delete from sessions where token_hash = $1`, [hash]);
console.log(JSON.stringify({ deleted: r.rowCount }));
await db.end();
