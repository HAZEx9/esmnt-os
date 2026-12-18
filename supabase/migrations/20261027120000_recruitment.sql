-- Quasar · designed and built by Haze
-- HR › Recruitment: applications moving through a pipeline, a bank of interview questions,
-- and interviews with their recording and a score for each question asked.
-- Everything here is for whoever runs the floor (is_full_access); candidates are not staff and
-- reps never see them. Recordings live in a private storage bucket under the same rule.

create table public.applications (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) > 0),
  email       text,
  phone       text,
  position    text not null default 'Sales agent',
  source      text not null default '',             -- where they came from: referral, LinkedIn, walk-in...
  stage       text not null default 'applied'
              check (stage in ('applied', 'screening', 'interview', 'offer', 'hired', 'rejected')),
  rating      int check (rating between 1 and 5),
  notes       text not null default '',
  created_by  text references public.people(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- position null: asked of every role. sort orders the bank; retired questions stay so old
-- interviews keep their wording, but are no longer offered.
create table public.interview_questions (
  id          uuid primary key default gen_random_uuid(),
  text        text not null check (length(trim(text)) > 0),
  position    text,
  sort        int not null default 0,
  active      boolean not null default true,
  created_by  text references public.people(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table public.interviews (
  id              uuid primary key default gen_random_uuid(),
  application_id  uuid not null references public.applications(id) on delete cascade,
  held_on         date not null default current_date,
  interviewer     text references public.people(id) on delete set null,
  recording_path  text,                                -- object in the 'recordings' bucket
  recording_name  text,
  recording_type  text,
  recording_size  bigint,
  summary         text not null default '',
  verdict         text check (verdict in ('yes', 'maybe', 'no')),
  created_at      timestamptz not null default now()
);

create table public.interview_answers (
  interview_id  uuid not null references public.interviews(id) on delete cascade,
  question_id   uuid not null references public.interview_questions(id) on delete cascade,
  score         int check (score between 1 and 5),
  note          text not null default '',
  primary key (interview_id, question_id)
);

create index on public.applications (stage, created_at desc);
create index on public.interviews (application_id);

create function public.touch_application() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end;
$$;
create trigger applications_touch before update on public.applications
  for each row execute function public.touch_application();

alter table public.applications enable row level security;
alter table public.interview_questions enable row level security;
alter table public.interviews enable row level security;
alter table public.interview_answers enable row level security;

create policy hr on public.applications for all to authenticated
  using ((select public.is_full_access())) with check ((select public.is_full_access()));
create policy hr on public.interview_questions for all to authenticated
  using ((select public.is_full_access())) with check ((select public.is_full_access()));
create policy hr on public.interviews for all to authenticated
  using ((select public.is_full_access())) with check ((select public.is_full_access()));
create policy hr on public.interview_answers for all to authenticated
  using ((select public.is_full_access())) with check ((select public.is_full_access()));

alter publication supabase_realtime add table public.applications, public.interview_questions,
  public.interviews, public.interview_answers;

-- ---------------------------------------------------------------- recordings
-- Private: files are only ever handed out as short-lived signed links. 200 MB covers an hour of
-- compressed audio or a short video; audio and video only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recordings', 'recordings', false, 209715200, array['audio/*', 'video/*'])
on conflict (id) do nothing;

create policy "hr reads recordings" on storage.objects for select to authenticated
  using (bucket_id = 'recordings' and (select public.is_full_access()));
create policy "hr uploads recordings" on storage.objects for insert to authenticated
  with check (bucket_id = 'recordings' and (select public.is_full_access()));
create policy "hr removes recordings" on storage.objects for delete to authenticated
  using (bucket_id = 'recordings' and (select public.is_full_access()));

-- ---------------------------------------------------------------- a starting question bank
insert into public.interview_questions (text, position, sort) values
  ('Walk me through your last role. What did a normal day look like?', null, 1),
  ('Why do you want to work here, and why now?', null, 2),
  ('Tell me about a time you had to win someone over who said no at first.', 'Sales agent', 3),
  ('Sell me this pen. Take two minutes.', 'Sales agent', 4),
  ('How do you handle a day where nothing closes?', 'Sales agent', 5),
  ('Our shifts run 16:00 to 01:00 with set breaks. How does that fit your life?', null, 6),
  ('What would your last manager say you need to work on?', null, 7),
  ('Do you have any questions for us?', null, 8);
