import pg from "/tmp/pharma/node_modules/pg/lib/index.js";
import { readFileSync } from "node:fs";
const db=new pg.Client({connectionString:readFileSync("/tmp/pharma-db-url","utf8").replace("&channel_binding=require","").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
await db.query(`insert into role_permissions (role_key, perm) values ('pharmacist','prescriptions.write'), ('pharmacist','sales.hold') on conflict do nothing`);
await db.query(`insert into audit_log (actor_id, actor_name, role, action, entity, entity_id, summary) values (null,$1,$2,$3,$4,$5,$6)`,
 ['Instinct (تنفيذ أمر)','system','role.permissions_updated','role','pharmacist','دور الصيدلي: أُضيفت prescriptions.write و sales.hold بعد بنائهما — 22 صلاحية سارية و3 قيد البناء']);
const r=await db.query(`select count(*)::int n from role_permissions where role_key='pharmacist'`);
console.log('pharmacist perms now', r.rows[0].n);
await db.end();
