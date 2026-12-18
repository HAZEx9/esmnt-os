-- Quasar · designed and built by Haze
-- The person file. Every file about a person (an applicant, a member of staff, a sales lead)
-- shows a record number the system gives it, and keeps "heard about us via" apart from the
-- source (the channel they came in by, such as the Work with us form).
--   record_no   one running number shared by all three, so no two files ever show the same one;
--               it means nothing beyond "this file" (existing rows are numbered as the column is added)
--   heard_via   who or what sent them: LinkedIn, a friend, typed in with no link to go on

create sequence if not exists public.record_no_seq start with 1001;
-- every role that adds a row (the app, the website intake) draws the next number
grant usage, select on sequence public.record_no_seq to public;

alter table public.applications
  add column if not exists record_no bigint unique default nextval('public.record_no_seq'),
  add column if not exists heard_via text not null default '';

alter table public.people
  add column if not exists record_no bigint unique default nextval('public.record_no_seq');

alter table public.sales_records
  add column if not exists record_no bigint unique default nextval('public.record_no_seq'),
  add column if not exists heard_via text not null default '';

-- website applications wrote "Website (LinkedIn)": the bracket is how they heard of us
update public.applications
   set heard_via = substring(source from '\(([^)]+)\)\s*$'),
       source    = trim(regexp_replace(source, '\s*\([^)]+\)\s*$', ''))
 where heard_via = '' and source ~ '\([^)]+\)\s*$';

notify pgrst, 'reload schema';
