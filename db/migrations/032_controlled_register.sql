-- 032 · Controlled and narcotic items: a flag, a register, and one setting.
--
-- Additive and idempotent on purpose. Nothing here drops, renames or rewrites an existing value:
--   * the flag is a new column with a default that leaves every existing product non-controlled;
--   * the register is a new table;
--   * the setting is one row, off, inserted only if it is not already there.

alter table products
  add column if not exists controlled text not null default 'none';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'products_controlled_check'
  ) then
    alter table products
      add constraint products_controlled_check check (controlled in ('none', 'controlled', 'narcotic'));
  end if;
end $$;

create table if not exists controlled_register (
  id            uuid primary key default gen_random_uuid(),
  branch_id     uuid not null references branches(id),
  product_id    uuid not null references products(id),
  batch_id      uuid references batches(id),
  sale_id       uuid references sales(id),
  sale_line_id  uuid references sale_lines(id),
  qty           numeric(14,3) not null,
  schedule      text not null default 'controlled',
  dispensed_by  uuid references users(id),
  dispensed_at  timestamptz not null default now(),
  patient_name  text,
  prescriber    text,
  prescription_no text,
  note          text
);

create index if not exists controlled_register_branch_time
  on controlled_register (branch_id, dispensed_at desc);

insert into settings (key, value)
values ('controlled_requires_approval', '{"on": false}'::jsonb)
on conflict (key) do nothing;
