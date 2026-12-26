import pg from 'pg';
import fs from 'fs';
const url = fs.readFileSync('/tmp/pharma-db-url','utf8').trim();
const c = new pg.Client({connectionString:url, ssl:{rejectUnauthorized:false}});
await c.connect();
const r = await c.query(process.argv[2], process.argv[3]?JSON.parse(process.argv[3]):[]);
console.log(JSON.stringify(r.rows));
await c.end();
