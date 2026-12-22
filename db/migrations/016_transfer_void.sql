-- A transfer the checks raised can be retired from the books without deleting it: the
-- row and its lines stay, and the list stops counting it.
alter table transfers add column if not exists voided_at timestamptz;
alter table transfers add column if not exists void_reason text;
