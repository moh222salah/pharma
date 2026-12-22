-- A staff account the build or a check created can be retired without deleting it: the
-- row, its sales and its shifts stay, and the staff list stops counting it. `demo` marks
-- an account that exists to show the screens, so nobody reads it as real staff.
alter table users add column if not exists voided_at timestamptz;
alter table users add column if not exists void_reason text;
alter table users add column if not exists demo boolean not null default false;
