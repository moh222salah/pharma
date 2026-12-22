-- A return can be retired from the books without deleting the row: the customer's
-- paper, the stock movement and the audit trail all stay, and every total stops
-- counting it. Used for artifacts a build or a check left behind, never for a
-- customer's return without a stated reason.
alter table returns add column if not exists voided_at timestamptz;
alter table returns add column if not exists void_reason text;
create index if not exists returns_live_idx on returns(branch_id, created_at) where voided_at is null;
