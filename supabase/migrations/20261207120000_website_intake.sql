-- Quasar · designed and built by Haze
-- Website intake: the forms on the Legacy website post straight into Quasar.
--   Careers applications land in HR › Recruitment as new applications, with the resume, photo
--   and voice note in the same buckets as everything else.
--   Every other form (contact, for now) lands in Sales › Website inbox.
-- The public endpoint is the API gateway (gcp/api/server.mjs, /intake/v1/*). It writes as the
-- database owner, so nothing here is open to anon: both tables stay HR-only (is_full_access).

-- ---------------------------------------------------------------- applications from the site
-- reference: the code the applicant was shown (LGC-...), so a call or email can be matched.
-- web_form: every answer exactly as the website sent it, kept read-only beside the file.
alter table public.applications
  add column reference text unique,
  add column web_form  jsonb;

-- ---------------------------------------------------------------- the website inbox
create table public.website_messages (
  id          uuid primary key default gen_random_uuid(),
  site        text not null default 'legacy',
  form        text not null default 'contact',
  name        text not null default '',
  email       text not null default '',
  phone       text not null default '',
  message     text not null default '',
  data        jsonb not null default '{}',              -- any other field the form sent
  status      text not null default 'new' check (status in ('new', 'handled', 'spam')),
  handled_by  text references public.people(id) on delete set null,
  handled_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index on public.website_messages (created_at desc);
alter table public.website_messages enable row level security;
create policy hr on public.website_messages for all to authenticated
  using ((select public.is_full_access())) with check ((select public.is_full_access()));
alter publication supabase_realtime add table public.website_messages;

-- ---------------------------------------------------------------- rate limits
-- One row per accepted or refused submission, by a salted hash of the sender's IP (never the
-- IP itself). Its own schema, which PostgREST does not serve, so only the gateway sees it.
create schema if not exists intake;
revoke all on schema intake from public;
create table intake.hits (
  ip_hash  text not null,
  form     text not null,
  outcome  text not null,                              -- saved, spam, limited, refused
  at       timestamptz not null default now()
);
create index on intake.hits (ip_hash, at desc);
create index on intake.hits (at desc);
