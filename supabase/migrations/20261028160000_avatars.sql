-- Quasar · designed and built by Haze
-- Avatars: everyone is an astronaut. Each person may save their own look; everyone signed
-- in can see them all (they show beside names across the app).
create table public.avatars (
  person_id  text primary key references public.people(id) on delete cascade,
  config     jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.avatars enable row level security;
create policy avatars_read on public.avatars for select to authenticated using (public.my_person() is not null);
create policy avatars_own on public.avatars for insert to authenticated with check (person_id = public.my_person());
create policy avatars_change on public.avatars for update to authenticated using (person_id = public.my_person()) with check (person_id = public.my_person());
create policy avatars_drop on public.avatars for delete to authenticated using (person_id = public.my_person());
alter publication supabase_realtime add table public.avatars;
