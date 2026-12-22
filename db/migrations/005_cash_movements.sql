-- cash drawer movements: an expense or a deposit inside a shift
create table if not exists cash_movements (
  id uuid primary key default gen_random_uuid(),
  client_id text not null unique,
  branch_id uuid not null references branches(id),
  shift_id uuid references shifts(id),
  kind text not null check (kind in ('expense','deposit')),
  amount numeric(12,2) not null check (amount > 0),
  reason text,
  created_by uuid references users(id),
  device_id text,
  created_at timestamptz not null default now()
);
create index if not exists cash_movements_shift_idx on cash_movements(shift_id);
