-- A demo session reads a separate database. The flag lives on the session row, not on a
-- cookie a route could forget, so every query in that session is bound to the demo database.
alter table sessions add column if not exists demo boolean not null default false;
