-- Quasar · designed and built by Haze
-- HR documents. The seven Arabic templates (contract, failed probation, warning, termination,
-- non-renewal, final clearance, certificate) are filled from what is on file here, and every
-- document that is printed is kept, with the exact values it was printed with, its number, how
-- it was delivered and a scan of the signed copy.
--   hr_files      one row per person: employee number, Arabic name, ID, contract dates, ID copy
--   hr_documents  each document issued
--   warnings      gain the level, the violation, its date, the hearing date and the clause
--   hr-files      a private bucket for ID copies and signed scans
-- Same rule as the rest of the personal record: you see your own, whoever runs the floor
-- (is_full_access) sees and writes everyone's.

-- ---------------------------------------------------------------- the HR file
create table public.hr_files (
  person_id       text primary key references public.people(id) on delete cascade,
  employee_no     text unique,                          -- الرقم الوظيفي
  name_ar         text not null default '',             -- the four-part name, as on their ID
  title_ar        text not null default '',             -- the job title as printed
  department      text not null default '',
  id_number       text not null default '',             -- national number, or passport number
  nationality     text not null default '',
  address         text not null default '',
  contract_start  date,
  contract_end    date,                                 -- HR is reminded 30 days before
  probation_end   date,                                 -- at most three months after the start
  rest_day        text not null default '',
  id_doc_path     text,                                 -- copy of the ID or passport, in hr-files
  updated_at      timestamptz not null default now(),
  constraint hr_files_probation_3m check (probation_end is null or contract_start is null
    or probation_end <= contract_start + interval '3 months')
);
alter table public.hr_files enable row level security;
create policy read on public.hr_files for select to authenticated
  using (person_id = (select public.my_person()) or (select public.is_full_access()));
create policy write on public.hr_files for all to authenticated
  using ((select public.is_full_access())) with check ((select public.is_full_access()));

-- ---------------------------------------------------------------- documents issued
create table public.hr_documents (
  id          uuid primary key default gen_random_uuid(),
  person_id   text not null references public.people(id) on delete cascade,
  kind        text not null check (kind in ('contract', 'failed_probation', 'warning', 'termination', 'non_renewal', 'clearance', 'certificate')),
  doc_no      text not null default '',                 -- W-2026-004 and so on
  title       text not null default '',
  fields      jsonb not null default '{}'::jsonb,      -- the values it was printed with, so a reprint matches
  warning_id  uuid references public.warnings(id) on delete set null,
  delivery    text not null default '' check (delivery in ('', 'signed', 'refused')),  -- refused: two witnesses signed
  scan_path   text,                                     -- the signed copy, in hr-files
  issued_on   date not null default current_date,
  issued_by   text references public.people(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index on public.hr_documents (person_id);
alter table public.hr_documents enable row level security;
create policy read on public.hr_documents for select to authenticated
  using (person_id = (select public.my_person()) or (select public.is_full_access()));
create policy write on public.hr_documents for all to authenticated
  using ((select public.is_full_access())) with check ((select public.is_full_access()));

-- ---------------------------------------------------------------- warnings
alter table public.warnings
  add column level          text not null default '',   -- تنبيه خطي / الإنذار الأول / الثاني / الثالث والنهائي
  add column category       text not null default '',   -- the violation, from the internal regulations list
  add column violation_day  date,
  add column hearing_day    date,                       -- they were heard before it was issued (Art. 48)
  add column clause         text not null default '';   -- the clause in the internal regulations

-- ---------------------------------------------------------------- files
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hr-files', 'hr-files', false, 20971520, array['image/*', 'application/pdf'])
on conflict (id) do nothing;
create policy "hr reads hr files" on storage.objects for select to authenticated
  using (bucket_id = 'hr-files' and (select public.is_full_access()));
create policy "hr uploads hr files" on storage.objects for insert to authenticated
  with check (bucket_id = 'hr-files' and (select public.is_full_access()));
create policy "hr removes hr files" on storage.objects for delete to authenticated
  using (bucket_id = 'hr-files' and (select public.is_full_access()));
