-- Signing in as another user is a session that knows who it belongs to: the original person stays
-- on the row, so the bar can name him, the exit can restore him, and the audit can say both names.
alter table sessions add column if not exists impersonated_by uuid references users(id);
create index if not exists sessions_impersonated_by on sessions (impersonated_by) where impersonated_by is not null;
