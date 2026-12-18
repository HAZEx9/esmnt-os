-- Quasar · designed and built by Haze
-- IT › Change log: what changed, and when, in each system IT looks after - the internal system
-- and the two websites to begin with. Logs can be renamed and more added. Every member of staff
-- can read them; whoever runs the floor writes them.

create table public.changelogs (
  id    text primary key,
  name  text not null check (length(trim(name)) > 0),
  url   text not null default '',
  sort  int  not null default 0
);

create table public.changelog_entries (
  id          uuid primary key default gen_random_uuid(),
  log_id      text not null references public.changelogs(id) on delete cascade,
  day         date not null default current_date,
  version     text not null default '',
  kind        text not null default 'improved' check (kind in ('new', 'improved', 'fixed', 'removed', 'security')),
  title       text not null check (length(trim(title)) > 0),
  body        text not null default '',
  author      text references public.people(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index on public.changelog_entries (log_id, day desc);

alter table public.changelogs enable row level security;
alter table public.changelog_entries enable row level security;

create policy read on public.changelogs for select to authenticated using ((select public.me_staff()));
create policy write on public.changelogs for all to authenticated
  using ((select public.is_full_access())) with check ((select public.is_full_access()));
create policy read on public.changelog_entries for select to authenticated using ((select public.me_staff()));
create policy write on public.changelog_entries for all to authenticated
  using ((select public.is_full_access())) with check ((select public.is_full_access()));

alter publication supabase_realtime add table public.changelogs, public.changelog_entries;

insert into public.changelogs (id, name, sort) values
  ('system', 'System', 1),
  ('website-1', 'Website 1', 2),
  ('website-2', 'Website 2', 3);
