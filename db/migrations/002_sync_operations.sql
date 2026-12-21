-- Durable idempotent inbox for device-originated offline operations.
-- Business effects are intentionally not applied by this migration or endpoint.
create table if not exists sync_operations (
  id uuid primary key default gen_random_uuid(),
  op_id uuid not null unique,
  device_id text not null,
  device_seq bigint not null check (device_seq > 0),
  branch_id uuid not null references branches(id),
  user_id uuid not null references users(id),
  operation_type text not null check (operation_type in ('shift.open','shift.close','cash.move','return','count','receive')),
  occurred_at timestamptz not null,
  schema_version integer not null check (schema_version > 0),
  payload jsonb not null,
  payload_hash text not null,
  status text not null default 'received' check (status in ('received','applied','conflict','rejected')),
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  result jsonb,
  error_code text,
  unique (device_id, device_seq)
);

create index if not exists sync_operations_branch_status_idx
  on sync_operations(branch_id, status, received_at);
create index if not exists sync_operations_device_sequence_idx
  on sync_operations(device_id, device_seq);
