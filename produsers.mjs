import pg from "/tmp/pharma/node_modules/pg/lib/index.js";
import { readFileSync } from "node:fs";
const db = new pg.Client({ connectionString: readFileSync("/tmp/pharma-db-url","utf8").replace("&channel_binding=require","").trim(), ssl:{rejectUnauthorized:false} });
await db.connect();
const r = await db.query(`select email, role, active from users order by created_at`);
console.log(JSON.stringify(r.rows)); await db.end();
