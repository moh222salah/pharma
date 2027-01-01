-- «مشاهد»: a role that sees the whole system and changes nothing. Its permissions are the read
-- ones only; the server refuses every write for it independently of the buttons on the screen.
insert into roles (key, name_ar, name_en, is_system, locked)
values ('viewer', 'مشاهد', 'Viewer', false, false)
on conflict (key) do update set name_ar = excluded.name_ar, name_en = excluded.name_en, voided_at = null;

insert into role_permissions (role_key, perm)
select 'viewer', p from unnest(array[
  'availability.view','chat.view','customers.view','expiry.view','integrations.view','labels.view',
  'movements.view','pos.view','print.view','products.read','purchases.view','reports.all',
  'returns.view','sales.view','shifts.view','stock.view','today.view','transfers.view','users.view'
]) as p
on conflict do nothing;
