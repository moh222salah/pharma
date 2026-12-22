-- the sync protocol: one row per operation accepted from a device
create table if not exists devices (
  id text primary key,
  branch_id uuid references branches(id),
  label text,
  last_seq bigint not null default 0,
  enrolled_at timestamptz not null default now(),
  last_seen timestamptz
);

create table if not exists sync_ops (
  op_id uuid primary key,
  device_id text not null,
  seq bigint not null,
  type text not null,
  result text not null default 'applied',
  payload jsonb,
  received_at timestamptz not null default now(),
  applied_at timestamptz,
  unique (device_id, seq)
);
create index if not exists sync_ops_device_idx on sync_ops(device_id, seq desc);

-- what a device pulls: a change feed written by the domain operations
create table if not exists change_feed (
  id bigserial primary key,
  entity text not null,
  entity_id text not null,
  branch_id uuid,
  payload jsonb,
  changed_at timestamptz not null default now()
);
create index if not exists change_feed_branch_idx on change_feed(branch_id, id);
