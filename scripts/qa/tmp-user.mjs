import pg from "pg"; import fs from "node:fs"; import { scryptSync, randomBytes } from "node:crypto";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const pass = process.env.TMP_PASS || "Tmp-"+randomBytes(4).toString("hex");
const salt = randomBytes(16);
const key = scryptSync(pass, salt, 64, { N: 16384, r: 8, p: 1 });
const hash = `scrypt$16384$8$1$${salt.toString("base64")}$${key.toString("base64")}`;
const branch = (await db.query(`select id from branches where not is_test order by code limit 1`)).rows[0].id;
if (process.argv.includes("--delete")) {
  await db.query(`delete from users where email = 'tmpqa@pharma.local'`);
  console.log(JSON.stringify({deleted:true}));
} else {
  await db.query(`insert into users (email, name, role, branch_id, password_hash, active)
    values ('tmpqa@pharma.local','مراجعة مؤقتة','owner',$1,$2,true)
    on conflict (email) do update set password_hash = excluded.password_hash, active = true`, [branch, hash]);
  console.log(JSON.stringify({email:"tmpqa@pharma.local", password:pass}));
}
await db.end();
