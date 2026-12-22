-- Outbound integrations get their own queue. A sale is committed before anything is sent,
-- so an adapter that is off, slow or broken can never hold up a sale or a print.
create table if not exists integration_queue (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('einvoice','tracking')),
  ref_type text not null,
  ref_id text not null,
  payload jsonb not null,
  status text not null default 'queued' check (status in ('queued','sent','failed','skipped')),
  attempts int not null default 0,
  last_error text,
  external_id text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (channel, ref_type, ref_id)
);
create index if not exists integration_queue_pending_idx
  on integration_queue (channel, status, created_at);

create table if not exists integration_runs (
  id uuid primary key default gen_random_uuid(),
  channel text not null,
  mode text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  sent int not null default 0,
  failed int not null default 0,
  note text
);
