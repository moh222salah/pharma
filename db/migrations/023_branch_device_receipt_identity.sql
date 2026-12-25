-- Allocate stable till codes per branch. A browser installation receives its code while online,
-- then can create unique daily receipt references offline for as long as its local IndexedDB survives.
alter table branch_counters
  add column if not exists device_seq integer not null default 0;

create table if not exists branch_devices (
  branch_id uuid not null references branches(id) on delete cascade,
  installation_id uuid not null,
  device_id text not null,
  device_code text not null,
  created_at timestamptz not null default now(),
  primary key (branch_id, installation_id),
  unique (branch_id, device_code),
  check (device_code ~ '^[0-9]{2,4}$')
);

create index if not exists branch_devices_device_idx
  on branch_devices (device_id, branch_id);
