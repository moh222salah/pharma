-- Customer profile and a loyalty programme whose truth is an append-only ledger, never a mutable
-- balance. Every write carries an idempotency key, because the till is offline-first and a sale
-- synced twice must not earn twice.
create extension if not exists pg_trgm;

alter table customers add column if not exists organization text not null default 'default';
alter table customers add column if not exists phone_norm text;
alter table customers add column if not exists alt_phone text;
alter table customers add column if not exists gender text;
alter table customers add column if not exists birthdate date;
alter table customers add column if not exists email text;
alter table customers add column if not exists governorate text;
alter table customers add column if not exists address text;
alter table customers add column if not exists tags text[] not null default '{}';
alter table customers add column if not exists created_by uuid;
alter table customers add column if not exists updated_at timestamptz not null default now();
alter table customers add column if not exists is_active boolean not null default true;
alter table customers add column if not exists merged_into uuid references customers(id);

update customers set phone_norm = nullif(regexp_replace(coalesce(phone,''), '[^0-9+]', '', 'g'), '') where phone_norm is null;
-- The registry has duplicate phone rows from the early till: the earliest of each phone is the live
-- customer and the rest point at it, so no history is lost and the unique rule can hold.
with ranked as (
  select id, organization, phone_norm,
         row_number() over (partition by organization, phone_norm order by created_at, id) as rn,
         first_value(id) over (partition by organization, phone_norm order by created_at, id) as keeper
    from customers where phone_norm is not null
)
update customers c set merged_into = r.keeper
  from ranked r where c.id = r.id and r.rn > 1;
create unique index if not exists customers_org_phone_idx on customers (organization, phone_norm) where phone_norm is not null and merged_into is null;
create index if not exists customers_name_trgm_idx on customers using gin (name gin_trgm_ops);
create index if not exists customers_phone_trgm_idx on customers using gin (phone_norm gin_trgm_ops);

create table if not exists customer_prescriptions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers(id) on delete cascade,
  rx_no text not null,
  doctor_name text,
  issued_at date,
  sale_id uuid,
  notes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (customer_id, rx_no)
);

create table if not exists loyalty_settings (
  organization text primary key default 'default',
  earn_per_point_egp numeric(12,2) not null default 10,
  point_value_egp numeric(12,2) not null default 0.25,
  max_redeem_percent numeric(5,2) not null default 50,
  tiers_enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into loyalty_settings (organization) values ('default') on conflict do nothing;

create table if not exists points_ledger (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers(id) on delete cascade,
  sale_id uuid,
  delta integer not null,
  reason text not null,
  balance_after integer not null,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  created_by uuid
);
create index if not exists points_ledger_customer_idx on points_ledger (customer_id, created_at desc);
