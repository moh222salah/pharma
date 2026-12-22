-- A shift and a purchase order can be retired from the books the same way a return is:
-- the row, its cash movements and its lines stay, and the totals stop counting it.
alter table shifts add column if not exists voided_at timestamptz;
alter table shifts add column if not exists void_reason text;
alter table purchases add column if not exists voided_at timestamptz;
alter table purchases add column if not exists void_reason text;
