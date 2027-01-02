-- His order, 13:10: a person is shown by their name and their title, not by a login word.
alter table users add column if not exists job_title_ar text;
alter table users add column if not exists job_title_en text;
update users set name = 'Mohamed Salah', job_title_ar = 'مدير النظام', job_title_en = 'System Administrator'
 where lower(email) = 'moh222salah@gmail.com' and (name = 'Admin' or name = 'admin' or name is null or name = '');
