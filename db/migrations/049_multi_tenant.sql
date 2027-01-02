-- Every pharmacy organisation sees only its own rows. The database enforces it: the application
-- runs each statement as pharma_app, which is subject to row level security, and the organisation
-- is derived from the signed-in session, never from anything the application passes in.

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Everything that exists today belongs to one organisation.
insert into organizations (id, name) values ('00000000-0000-4000-8000-000000000001', 'Legacy pharmacy');

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'pharma_app') then
    create role pharma_app nologin noinherit;
  end if;
  execute format('grant pharma_app to %I', current_user);
end $$;

-- Sessions first: app_org() reads the column.
alter table sessions add column org_id uuid references organizations(id);
update sessions set org_id = '00000000-0000-4000-8000-000000000001';

-- Inside the application role the organisation comes from the session and from nowhere else.
-- Maintenance scripts connect as the table owner: they name it with app.org_id, and may leave it
-- out only while there is exactly one organisation.
create function app_org() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if current_setting('role', true) = 'pharma_app' then
    return (select s.org_id from sessions s
              join users u on u.id = s.user_id and u.org_id = s.org_id
              join organizations o on o.id = s.org_id and o.active
             where s.token_hash = current_setting('app.session', true) and s.expires_at > now() and u.active);
  end if;
  return coalesce(nullif(current_setting('app.org_id', true), '')::uuid,
                  (select id from organizations where (select count(*) from organizations) = 1));
end $$;

do $$
declare t text;
begin
  for t in
    select tablename from pg_tables
     where schemaname = 'public'
       and tablename not in ('organizations', 'schema_migrations', 'login_attempts', 'sessions')
  loop
    execute format('alter table %I add column org_id uuid references organizations(id)', t);
    execute format('update %I set org_id = %L', t, '00000000-0000-4000-8000-000000000001');
  end loop;
  set constraints all immediate;
  for t in
    select tablename from pg_tables
     where schemaname = 'public' and tablename not in ('organizations', 'schema_migrations', 'login_attempts')
  loop
    execute format('alter table %I alter column org_id set default app_org(), alter column org_id set not null', t);
    execute format('create index %I on %I (org_id)', t || '_org_idx', t);
  end loop;
end $$;

-- Names and numbers that were unique in the whole database are unique within one organisation.
alter table users drop constraint users_role_fkey;
alter table role_permissions drop constraint role_permissions_role_key_fkey;
alter table roles drop constraint roles_pkey, add primary key (org_id, key);
alter table role_permissions drop constraint role_permissions_pkey, add primary key (org_id, role_key, perm);
alter table users add constraint users_role_org_fk
  foreign key (org_id, role) references roles (org_id, key);
alter table role_permissions add constraint role_permissions_role_org_fk
  foreign key (org_id, role_key) references roles (org_id, key) on delete cascade;

alter table settings drop constraint settings_pkey, add primary key (org_id, key);
alter table loyalty_settings drop constraint loyalty_settings_pkey, add primary key (org_id, organization);
alter table devices drop constraint devices_pkey, add primary key (org_id, id);
alter table sync_ops drop constraint sync_ops_pkey, add primary key (org_id, op_id),
  drop constraint sync_ops_device_id_seq_key, add unique (org_id, device_id, seq);
alter table branches drop constraint branches_code_key, add unique (org_id, code);
alter table products drop constraint products_sku_key, add unique (org_id, sku);
alter table sales drop constraint sales_client_id_key, add unique (org_id, client_id);
alter table returns drop constraint returns_client_id_key, add unique (org_id, client_id);
alter table cash_movements drop constraint cash_movements_client_id_key, add unique (org_id, client_id);
alter table purchases drop constraint purchases_number_key, add unique (org_id, number);
alter table transfers drop constraint transfers_number_key, add unique (org_id, number);
alter table terminals drop constraint terminals_device_key_key, add unique (org_id, device_key);
alter table points_ledger drop constraint points_ledger_idempotency_key_key, add unique (org_id, idempotency_key);
alter table integration_queue drop constraint integration_queue_channel_ref_type_ref_id_key,
  add unique (org_id, channel, ref_type, ref_id);
alter table chat_conversations drop constraint chat_conversations_direct_key_key, add unique (org_id, direct_key);

drop index customers_phone_key;
create unique index customers_phone_key on customers (org_id, phone) where phone is not null;
drop index customers_org_phone_idx;
create unique index customers_org_phone_idx on customers (org_id, organization, phone_norm)
  where phone_norm is not null and merged_into is null;
drop index branches_short_code_key;
create unique index branches_short_code_key on branches (org_id, short_code) where short_code is not null;

-- Row level security does not apply to foreign key checks, so every reference also carries the
-- organisation: a row cannot point at another organisation's branch, product, user or sale.
do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass::text as child, c.confrelid::regclass::text as parent,
           a.attname as col, pa.attname as refcol
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      join pg_attribute pa on pa.attrelid = c.confrelid and pa.attnum = c.confkey[1]
     where c.contype = 'f' and c.connamespace = 'public'::regnamespace
       and array_length(c.conkey, 1) = 1 and c.confrelid <> 'organizations'::regclass
  loop
    execute format('create unique index if not exists %I on %I (org_id, %I)',
                   r.parent || '_org_' || r.refcol || '_uk', r.parent, r.refcol);
    execute format('alter table %I add constraint %I foreign key (org_id, %I) references %I (org_id, %I) deferrable initially deferred',
                   r.child, left(r.child || '_' || r.col || '_org_fk', 63), r.col, r.parent, r.refcol);
  end loop;
end $$;

-- What a new organisation starts with: the system roles as they are on the day of this migration.
create table tenant_role_templates as
  select key, name_ar, name_en, is_system, locked from roles where is_system or key = 'viewer';
create table tenant_permission_templates as
  select p.role_key, p.perm from role_permissions p join roles r on r.org_id = p.org_id and r.key = p.role_key
   where r.is_system or r.key = 'viewer';

grant usage on schema public to pharma_app;
grant select, insert, update, delete on all tables in schema public to pharma_app;
grant usage, select, update on all sequences in schema public to pharma_app;
alter default privileges in schema public grant select, insert, update, delete on tables to pharma_app;
alter default privileges in schema public grant usage, select, update on sequences to pharma_app;
revoke all on tenant_role_templates, tenant_permission_templates from pharma_app;
revoke insert, update, delete on organizations, schema_migrations from pharma_app;
revoke insert, update on sessions from pharma_app;
revoke update, delete on login_attempts from pharma_app;

do $$
declare t text;
begin
  for t in
    select tablename from pg_tables
     where schemaname = 'public'
       and tablename not in ('organizations', 'schema_migrations', 'login_attempts', 'sessions',
                             'tenant_role_templates', 'tenant_permission_templates')
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy tenant on %I using (org_id = (select app_org())) with check (org_id = (select app_org()))', t);
  end loop;
end $$;

alter table organizations enable row level security;
create policy tenant on organizations using (id = (select app_org()));
alter table sessions enable row level security;
create policy tenant on sessions
  using (org_id = (select app_org()) or token_hash = current_setting('app.session', true));

-- Signing in happens before there is a session, so these two run as the owner.
create function app_login_user(p_email text)
returns table (id uuid, password_hash text, active boolean, role text, name text, demo boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select u.id, u.password_hash, u.active, u.role, u.name, u.demo
    from users u join organizations o on o.id = u.org_id and o.active
   where lower(u.email) = lower(p_email)
$$;

create function app_create_session(p_user uuid, p_hash text, p_expires timestamptz, p_agent text, p_by uuid, p_demo boolean)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_org uuid;
begin
  select org_id into v_org from users where id = p_user;
  if v_org is null then raise exception 'unknown user'; end if;
  -- Signing in as someone else is possible only for the person signed in now, inside one organisation.
  if p_by is not null and not exists (
    select 1 from sessions s where s.token_hash = current_setting('app.session', true)
       and s.user_id = p_by and s.org_id = v_org and s.expires_at > now()) then
    raise exception 'cross organisation sign-in refused';
  end if;
  insert into sessions (org_id, token_hash, user_id, expires_at, user_agent, impersonated_by, demo)
  values (v_org, p_hash, p_user, p_expires, p_agent, p_by, p_demo);
  return v_org;
end $$;

-- A new pharmacy: organisation, roles, first branch, owner and settings, or nothing at all.
-- For the platform operator only; the application role cannot call it.
create function app_create_organization(
  p_name text, p_owner_email text, p_owner_name text, p_password_hash text,
  p_branch_code text, p_branch_ar text, p_branch_en text)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_org uuid;
begin
  if exists (select 1 from users where lower(email) = lower(p_owner_email)) then
    raise exception 'email already in use';
  end if;
  insert into organizations (name) values (p_name) returning id into v_org;
  insert into roles (org_id, key, name_ar, name_en, is_system, locked)
    select v_org, key, name_ar, name_en, is_system, locked from tenant_role_templates;
  insert into role_permissions (org_id, role_key, perm)
    select v_org, role_key, perm from tenant_permission_templates;
  insert into branches (org_id, code, name_ar, name_en) values (v_org, p_branch_code, p_branch_ar, p_branch_en);
  insert into users (org_id, email, name, password_hash, role)
    values (v_org, lower(p_owner_email), p_owner_name, p_password_hash, 'owner');
  insert into settings (org_id, key, value) values
    (v_org, 'invoice', '{"pharmacy_code": "PH"}'),
    (v_org, 'controlled_requires_approval', '{"on": false}');
  insert into loyalty_settings (org_id, organization) values (v_org, 'default');
  return v_org;
end $$;

-- The sign-in screen shows the shop's own name and logo before anyone is signed in. With one
-- organisation it still does; with more, a visitor belongs to none of them and gets the defaults.
create function app_public_settings()
returns table (key text, value jsonb)
language sql stable security definer set search_path = public, pg_temp as $$
  select s.key, s.value from settings s
   where s.key in ('receipt', 'cashier_landing', 'shop', 'theme', 'shop_profile')
     and (select count(*) from organizations) = 1
$$;
revoke all on function app_public_settings() from public;
grant execute on function app_public_settings() to pharma_app;

revoke all on function app_create_organization(text, text, text, text, text, text, text) from public, pharma_app;
revoke all on function app_login_user(text), app_create_session(uuid, text, timestamptz, text, uuid, boolean) from public;
grant execute on function app_login_user(text), app_create_session(uuid, text, timestamptz, text, uuid, boolean) to pharma_app;
