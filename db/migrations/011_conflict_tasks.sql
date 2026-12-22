-- A conflict is work for a person, not a log line. It stays open until someone who saw
-- it decides what to do, and the decision is kept with the record.
alter table sync_conflicts add column if not exists resolved_at timestamptz;
alter table sync_conflicts add column if not exists resolved_by uuid references users(id);
alter table sync_conflicts add column if not exists resolution_note text;

create index if not exists sync_conflicts_open_idx
  on sync_conflicts (branch_id, created_at desc)
  where resolved_at is null;
