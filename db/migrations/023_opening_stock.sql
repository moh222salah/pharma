-- Opening stock may be entered without an expiry date: a shop opening its doors has shelves, not
-- batch cards. The date stays optional from here on, and a batch that has none is not "expired".
alter table batches alter column expiry_date drop not null;
alter table batches add column if not exists opening_stock boolean not null default false;
alter table batches add column if not exists import_ref text;
