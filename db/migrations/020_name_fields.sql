-- Every sellable item carries a clean Arabic name, a clean Latin name and its pack size in its own
-- column. Where the registry has no Arabic name, the row says so: name_ar_source = 'derived'.
alter table products add column if not exists pack_size text;
alter table products add column if not exists name_ar_source text not null default 'registry';
