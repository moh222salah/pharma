-- «مشاهد»: a role that sees the whole system and changes nothing. Its permissions are the read
-- ones only; the server refuses every write for it independently of the buttons on the screen.
-- Works before and after 045_multi_tenant.sql: after it, every organization gets its own copy.
do $$
declare
  perms constant text[] := array[
  'availability.view','chat.view','customers.view','expiry.view','integrations.view','labels.view',
  'movements.view','pos.view','print.view','products.read','purchases.view','reports.all',
  'returns.view','sales.view','shifts.view','stock.view','today.view','transfers.view','users.view'
];
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = current_schema() and table_name = 'roles' and column_name = 'org_id') then
    insert into roles (key, name_ar, name_en, is_system, locked)
    values ('viewer', 'مشاهد', 'Viewer', false, false)
    on conflict (key) do update set name_ar = excluded.name_ar, name_en = excluded.name_en, voided_at = null;
    insert into role_permissions (role_key, perm)
    select 'viewer', p from unnest(perms) as p on conflict do nothing;
  else
    execute $q$insert into roles (org_id, key, name_ar, name_en, is_system, locked)
      select id, 'viewer', 'مشاهد', 'Viewer', false, false from organizations
      on conflict (org_id, key) do update set name_ar = excluded.name_ar, name_en = excluded.name_en, voided_at = null$q$;
    execute $q$insert into role_permissions (org_id, role_key, perm)
      select o.id, 'viewer', p from organizations o cross join unnest($1) as p on conflict do nothing$q$ using perms;
  end if;
end $$;
