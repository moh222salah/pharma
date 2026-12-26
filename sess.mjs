import pg from "/tmp/pharma/node_modules/pg/lib/index.js";
import { readFileSync } from "node:fs";
const db=new pg.Client({connectionString:readFileSync("/tmp/pharma-db-url","utf8").replace("&channel_binding=require","").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const r=await db.query(`select count(*)::int n, min(created_at) first, max(created_at) last from sessions where user_agent='frame capture'`);
console.log(JSON.stringify(r.rows[0]));
const a=await db.query(`select count(*)::int n from sessions where user_agent<>'frame capture'`);
console.log('other sessions', JSON.stringify(a.rows[0]));
await db.end();
