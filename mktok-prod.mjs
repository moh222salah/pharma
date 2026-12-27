import pg from "/tmp/pharma/node_modules/pg/lib/index.js";
import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes, createHash } from "node:crypto";
const db = new pg.Client({ connectionString: readFileSync("/tmp/pharma-db-url","utf8").replace("&channel_binding=require","").trim(), ssl:{rejectUnauthorized:false} });
await db.connect();
const { rows } = await db.query(`select id, email, role from users where email = $1 and active`, [process.argv[2]]);
if (!rows.length) { console.log(JSON.stringify({error:"no user"})); process.exit(1); }
const token = randomBytes(32).toString("base64url");
const hash = createHash("sha256").update(token).digest("hex");
await db.query(`insert into sessions (token_hash, user_id, expires_at, user_agent) values ($1,$2, now() + interval '25 minutes', 'read-only live frame, deleted after capture')`, [hash, rows[0].id]);
writeFileSync("/tmp/tok-prod", token);
writeFileSync("/tmp/tok-prod-hash", hash);
console.log(JSON.stringify({ db:"pharma", user: rows[0].email, role: rows[0].role }));
await db.end();
