-- Quasar · designed and built by Haze
-- The staff register: people who leave are kept, marked as left with the day and the reason,
-- instead of being deleted. Their names stay on their deals, timesheets and pay; the floor,
-- the directory chart and the pickers show only active staff. An application that ends in a
-- hire points at the person it became.

alter table public.people
  add column status      text not null default 'active' check (status in ('active', 'left')),
  add column end_date    date,
  add column left_reason text not null default '',
  add constraint people_left_has_date check (status = 'active' or end_date is not null);

alter table public.applications
  add column person_id text references public.people(id) on delete set null;

create index on public.people (status);
