-- Quasar · designed and built by Haze
-- HR › Recruitment: the applicant card. Each application becomes a full file: personal and
-- contact details, a photo, a resume and a voice recording, a status inside each stage, a
-- history of everything that happened to it, and a scorecard for every meeting.
-- Same rule as before: whoever runs the floor (is_full_access) only.

-- ---------------------------------------------------------------- stages
-- The pipeline now follows the hiring path: new application, recruiter review, management
-- review, onboarding, employed (or rejected at any point).
alter table public.applications drop constraint applications_stage_check;
update public.applications set stage = case stage
  when 'applied' then 'new'
  when 'screening' then 'recruiter_review'
  when 'interview' then 'recruiter_review'
  when 'offer' then 'onboarding'
  when 'hired' then 'employed'
  else stage end;
alter table public.applications alter column stage set default 'new';
alter table public.applications add constraint applications_stage_check
  check (stage in ('new', 'recruiter_review', 'mgmt_review', 'onboarding', 'employed', 'rejected'));

-- ---------------------------------------------------------------- the file
alter table public.applications
  add column status          text not null default '',      -- within the stage; the list is still to come from Black Oasis
  add column name_ar         text not null default '',      -- the name in Arabic, as on their ID
  add column national_id     text,
  add column gender          text not null default '',
  add column nationality     text not null default '',
  add column citizenship     text not null default '',
  add column religion        text not null default '',
  add column marital_status  text not null default '',
  add column dob             date,
  add column country         text not null default '',
  add column address         text not null default '',
  add column linkedin        text not null default '',
  add column referred_by     text references public.people(id) on delete set null,
  add column first_time      boolean,
  add column worked_before   boolean,
  add column worked_period   text not null default '',
  add column has_license     boolean,
  add column graduate        boolean,
  add column university      text not null default '',
  add column major           text not null default '',
  add column shift_id        text references public.shifts(id) on delete set null,
  add column start_date      date,
  add column photo_path      text,                          -- objects in the 'applicant-files' bucket
  add column resume_path     text,
  add column resume_name     text,
  add column recording_path  text,                          -- the voice note they applied with, in 'recordings'
  add column recording_name  text,
  add column recording_type  text,
  add column recording_size  bigint,
  add column extra           jsonb not null default '{}';   -- the Extra notes tab: age, nationality, other

-- finding duplicates by email, phone or national ID
create index on public.applications (lower(email));
create index on public.applications (national_id);

-- ---------------------------------------------------------------- the history
-- One row per thing that happened: a stage change (with the status it landed on), a note
-- someone wrote, or something the system did (a meeting booked, a file added).
create table public.application_events (
  id              uuid primary key default gen_random_uuid(),
  application_id  uuid not null references public.applications(id) on delete cascade,
  kind            text not null check (kind in ('stage', 'note', 'system')),
  from_stage      text,
  to_stage        text,
  status          text not null default '',
  text            text not null default '' check (length(text) <= 500),
  created_by      text references public.people(id) on delete set null,
  created_at      timestamptz not null default now()
);
create index on public.application_events (application_id, created_at desc);
alter table public.application_events enable row level security;
create policy hr on public.application_events for all to authenticated
  using ((select public.is_full_access())) with check ((select public.is_full_access()));

-- ---------------------------------------------------------------- meetings and scorecards
-- An interview is now a meeting with a time, a kind and a mode, and its outcome form:
-- ratings (1 to 5 per area) and form (every other answer), both keyed by field name.
alter table public.interviews
  add column kind      text not null default 'first' check (kind in ('first', 'second', 'panel')),
  add column starts_at time,
  add column ends_at   time,
  add column mode      text not null default 'individual' check (mode in ('individual', 'group')),
  add column outcome   text not null default '',
  add column ratings   jsonb not null default '{}',
  add column form      jsonb not null default '{}';

alter publication supabase_realtime add table public.application_events;

-- ---------------------------------------------------------------- photos and resumes
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('applicant-files', 'applicant-files', false, 20971520, array['image/*', 'application/pdf'])
on conflict (id) do nothing;

create policy "hr reads applicant files" on storage.objects for select to authenticated
  using (bucket_id = 'applicant-files' and (select public.is_full_access()));
create policy "hr uploads applicant files" on storage.objects for insert to authenticated
  with check (bucket_id = 'applicant-files' and (select public.is_full_access()));
create policy "hr removes applicant files" on storage.objects for delete to authenticated
  using (bucket_id = 'applicant-files' and (select public.is_full_access()));
