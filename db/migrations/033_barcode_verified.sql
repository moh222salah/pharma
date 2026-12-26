-- A code the camera read carries a check digit that proves the read was clean. A code typed by hand
-- proves nothing, so the row records which of the two it was instead of treating them the same.
alter table products add column if not exists barcode_verified boolean not null default true;
