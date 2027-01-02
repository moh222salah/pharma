-- His order of 12:57: one order for the branches, the same on every screen. A single sort field
-- drives the side menu, the picker, settings, reports, stock and the users screen, so no screen can
-- disagree with another by sorting on a name or a code of its own.
alter table branches add column if not exists sort_index integer not null default 0;
create index if not exists branches_sort_idx on branches (sort_index);
