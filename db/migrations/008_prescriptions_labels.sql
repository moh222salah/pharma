-- prescriptions on the invoice, and what a label needs to print
alter table sales add column if not exists prescription_no text;
alter table sales add column if not exists doctor_name text;
alter table sales add column if not exists patient_name text;
create index if not exists sales_prescription_idx on sales(prescription_no) where prescription_no is not null;

alter table products add column if not exists label_note text;
