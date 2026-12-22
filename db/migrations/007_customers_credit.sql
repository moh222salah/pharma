-- customers and credit (آجل): a sale can be partly or fully on the customer's account
create table if not exists customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists customers_phone_key on customers(phone) where phone is not null;

create table if not exists customer_ledger (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers(id) on delete cascade,
  kind text not null check (kind in ('charge','payment','return')),
  amount numeric(12,2) not null,
  sale_id uuid references sales(id),
  note text,
  created_by uuid references users(id),
  created_at timestamptz not null default now()
);
create index if not exists customer_ledger_customer_idx on customer_ledger(customer_id, created_at desc);

alter table sale_payments drop constraint if exists sale_payments_method_check;
alter table sale_payments add constraint sale_payments_method_check check (method in ('cash','card','wallet','credit'));

alter table sales add column if not exists customer_id uuid references customers(id);
alter table sales add column if not exists on_credit numeric(12,2) not null default 0;
