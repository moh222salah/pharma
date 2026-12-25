-- Roles and their permissions live in the database from here on: the three built-in roles
-- become rows, a new role is a row plus its permission set, and a single person can be given
-- or denied one permission without inventing a role for them.

create table if not exists roles (
  key text primary key,
  name_ar text not null,
  name_en text not null,
  is_system boolean not null default false,
  locked boolean not null default false,
  created_at timestamptz not null default now(),
  voided_at timestamptz
);

create table if not exists role_permissions (
  role_key text not null references roles(key) on delete cascade,
  perm text not null,
  primary key (role_key, perm)
);

create table if not exists user_permissions (
  user_id uuid not null references users(id) on delete cascade,
  perm text not null,
  allowed boolean not null,
  primary key (user_id, perm)
);

insert into roles (key, name_ar, name_en, is_system, locked) values
  ('owner',   'مالك',      'Owner',   true, true),
  ('manager', 'مدير فرع',  'Manager', true, false),
  ('cashier', 'كاشير',     'Cashier', true, false)
on conflict (key) do nothing;

-- The owner role is locked and always holds everything; its rows are written for completeness.
insert into role_permissions (role_key, perm) values
  ('owner','today.view'),('owner','pos.view'),('owner','pos.sell'),('owner','sales.view'),('owner','sales.export'),
  ('owner','returns.view'),('owner','returns.create'),('owner','shifts.view'),('owner','shifts.own'),
  ('owner','customers.view'),('owner','customers.write'),('owner','products.read'),('owner','products.write'),
  ('owner','prices.write'),('owner','stock.view'),('owner','stock.receive'),('owner','stock.adjust'),
  ('owner','availability.view'),('owner','movements.view'),('owner','expiry.view'),('owner','transfers.view'),
  ('owner','transfers.create'),('owner','transfers.receive'),('owner','purchases.view'),('owner','purchases.manage'),
  ('owner','labels.view'),('owner','reports.branch'),('owner','reports.all'),('owner','integrations.view'),
  ('owner','settings.manage'),('owner','print.view'),('owner','print.manage'),('owner','users.view'),
  ('owner','users.manage'),('owner','audit.read'),('owner','branches.manage')
on conflict do nothing;

insert into role_permissions (role_key, perm) values
  ('manager','today.view'),('manager','pos.view'),('manager','pos.sell'),('manager','sales.view'),
  ('manager','returns.view'),('manager','returns.create'),('manager','shifts.view'),('manager','shifts.own'),
  ('manager','customers.view'),('manager','customers.write'),('manager','products.read'),('manager','products.write'),
  ('manager','stock.view'),('manager','stock.receive'),('manager','stock.adjust'),('manager','availability.view'),
  ('manager','movements.view'),('manager','expiry.view'),('manager','transfers.view'),('manager','transfers.create'),
  ('manager','transfers.receive'),('manager','purchases.view'),('manager','purchases.manage'),('manager','labels.view'),
  ('manager','reports.branch'),('manager','integrations.view'),('manager','print.view'),('manager','print.manage'),
  ('manager','audit.read'),('manager','branches.manage')
on conflict do nothing;

insert into role_permissions (role_key, perm) values
  ('cashier','today.view'),('cashier','pos.view'),('cashier','pos.sell'),('cashier','sales.view'),
  ('cashier','customers.view'),('cashier','products.read'),('cashier','stock.view'),('cashier','availability.view'),
  ('cashier','labels.view'),('cashier','shifts.view'),('cashier','shifts.own'),('cashier','print.view'),
  ('cashier','print.manage')
on conflict do nothing;

-- A custom role is any key, so the old three-value check has to go and a real reference takes over.
alter table users drop constraint if exists users_role_check;
alter table users drop constraint if exists users_role_fkey;
alter table users add constraint users_role_fkey foreign key (role) references roles(key);
