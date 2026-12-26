-- Invoice numbers, one sequence per branch per day.
-- The number is PH-B1-26122026-001: the pharmacy's own short code, the branch's short code,
-- the Cairo day, then the day's count for that branch. The counter lives in a row per branch per
-- day, so two tills selling in the same second take different rows-of-the-same-row through an
-- atomic upsert instead of racing on a read-then-write.
create table if not exists invoice_sequences (
  branch_id uuid not null references branches(id) on delete cascade,
  day       date not null,
  last_no   integer not null default 0,
  primary key (branch_id, day)
);

-- The pharmacy's short code is one setting used by every branch. PH stands until he sets his own.
insert into settings (key, value)
values ('invoice', '{"pharmacy_code":"PH"}'::jsonb)
on conflict (key) do nothing;
