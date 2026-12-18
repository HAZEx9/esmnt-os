-- Quasar · designed and built by Haze
-- Home: the quick links each person pins, in their order. One row per person, theirs alone.
create table public.home_pins (
  person_id  text primary key references public.people(id) on delete cascade,
  paths      text[] not null default '{}' check (cardinality(paths) <= 12),
  updated_at timestamptz not null default now()
);
alter table public.home_pins enable row level security;
create policy pins_own on public.home_pins for all to authenticated
  using (person_id = public.my_person()) with check (person_id = public.my_person());
