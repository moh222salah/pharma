import pg from "/tmp/pharma/node_modules/pg/lib/index.js";
import { readFileSync } from "node:fs";
const PHARM=["today.view","pos.view","pos.sell","sales.view","returns.view","returns.create","shifts.view","shifts.own","customers.view","customers.write","products.read","availability.view","expiry.view","transfers.view","transfers.create","purchases.view","labels.view","print.view","print.manage"];
const db=new pg.Client({connectionString:readFileSync("/tmp/pharma-db-url","utf8").replace("&channel_binding=require","").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const before=await db.query(`select perm from role_permissions where role_key='pharmacist' order by 1`);
console.log('PRODUCTION before:', before.rowCount, before.rows.map(x=>x.perm).join(','));
await db.query('begin');
await db.query(`delete from role_permissions where role_key='pharmacist' and perm <> all($1::text[])`,[PHARM]);
await db.query(`insert into role_permissions (role_key, perm) select 'pharmacist', unnest($1::text[]) on conflict do nothing`,[PHARM]);
await db.query(`insert into audit_log (actor_id, actor_name, role, action, entity, entity_id, summary) values (null,$1,$2,$3,$4,$5,$6)`,
 ['Instinct (تنفيذ أمر)', 'system', 'role.permissions_updated', 'role', 'pharmacist', 'دور الصيدلي: 19 صلاحية من 41 في المصفوفة، و6 قيد البناء (وصفة، تعليق فاتورة، تشغيلة، مراقبة، طلب شراء)']);
await db.query('commit');
const after=await db.query(`select perm from role_permissions where role_key='pharmacist' order by 1`);
console.log('PRODUCTION after:', after.rowCount, after.rows.map(x=>x.perm).join(','));
const users=await db.query(`select u.name, u.email, u.role from users u where u.role='pharmacist'`);
console.log('assigned users:', JSON.stringify(users.rows));
await db.end();
