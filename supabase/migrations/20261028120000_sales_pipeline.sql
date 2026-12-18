-- Quasar · designed and built by Haze
-- Sales: pipelines of stages and statuses, the records (leads and clients) moving through
-- them, custom fields, saved views, follow-ups, and an activity trail per record.
--
-- Who:
--   * a pipeline is shown to everyone, or to chosen staff only; whoever runs the floor sees all.
--     A pipeline someone cannot see hides its stages, statuses, fields, views, records, and the
--     records' activity and follow-ups (can_see_pipeline, in every policy below).
--   * every member of staff works records in the pipelines they can see: adds them, logs calls
--     and notes, books follow-ups. A record is changed by its owner or by whoever runs the floor.
--   * pipelines, stages, statuses, fields and shared views are shaped by whoever runs the floor.

create table public.sales_pipelines (
  id          text primary key,
  name        text not null check (length(trim(name)) between 1 and 60),
  color       text not null default '#2F6BFF',
  sort        int  not null default 0,
  active      boolean not null default true,              -- retired, never removed, while records point at it
  visibility  text not null default 'everyone' check (visibility in ('everyone', 'chosen')),
  viewers     text[] not null default '{}'                 -- person ids, when visibility = 'chosen'
);

create table public.sales_stages (
  id          uuid primary key default gen_random_uuid(),
  pipeline_id text not null references public.sales_pipelines(id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 40),
  color       text not null default '#8B8F99',
  sort        int  not null default 0,
  active      boolean not null default true,
  outcome     text check (outcome in ('won', 'lost'))      -- a closing stage, for the board's totals
);

create table public.sales_statuses (
  id        uuid primary key default gen_random_uuid(),
  stage_id  uuid not null references public.sales_stages(id) on delete cascade,
  name      text not null check (length(trim(name)) between 1 and 40),
  sort      int  not null default 0,
  active    boolean not null default true
);

-- Custom fields: per pipeline, or every pipeline when pipeline_id is null.
create table public.sales_fields (
  id          text primary key,                            -- the key values are stored under
  pipeline_id text references public.sales_pipelines(id) on delete cascade,
  label       text not null check (length(trim(label)) between 1 and 40),
  type        text not null check (type in ('text', 'number', 'date', 'select')),
  options     text[] not null default '{}',                -- a dropdown's choices
  sort        int  not null default 0,
  active      boolean not null default true
);

create table public.sales_records (
  id          uuid primary key default gen_random_uuid(),
  pipeline_id text not null references public.sales_pipelines(id),
  stage_id    uuid not null references public.sales_stages(id),
  status_id   uuid references public.sales_statuses(id),
  name        text not null check (length(trim(name)) > 0),
  company     text not null default '',
  phone       text not null default '',
  email       text not null default '',
  source      text not null default '',
  value       numeric not null default 0 check (value >= 0),
  owner       text references public.people(id) on delete set null,
  custom      jsonb not null default '{}',
  archived    boolean not null default false,
  created_by  text references public.people(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on public.sales_records (pipeline_id, archived, stage_id);
create index on public.sales_records (owner);

create table public.sales_activity (
  id         uuid primary key default gen_random_uuid(),
  record_id  uuid not null references public.sales_records(id) on delete cascade,
  kind       text not null check (kind in ('created', 'note', 'call', 'stage', 'owner', 'followup')),
  body       text not null default '',
  by_person  text references public.people(id) on delete set null,
  at         timestamptz not null default now()
);
create index on public.sales_activity (record_id, at desc);

create table public.sales_followups (
  id          uuid primary key default gen_random_uuid(),
  record_id   uuid not null references public.sales_records(id) on delete cascade,
  due_at      timestamptz not null,
  kind        text not null default 'call' check (kind in ('call', 'meeting', 'task')),
  note        text not null default '',
  assignee    text references public.people(id) on delete set null,
  done        boolean not null default false,
  done_at     timestamptz,
  created_by  text references public.people(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index on public.sales_followups (assignee, done, due_at);

-- Saved views: conditions [{ field, op, value }] matched all or any, and the columns shown.
create table public.sales_views (
  id          uuid primary key default gen_random_uuid(),
  pipeline_id text not null references public.sales_pipelines(id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 40),
  match       text not null default 'all' check (match in ('all', 'any')),
  conditions  jsonb not null default '[]',
  columns     text[] not null default '{}',
  shared      boolean not null default true,
  sort        int not null default 0,
  created_by  text references public.people(id) on delete set null,
  created_at  timestamptz not null default now()
);

create function public.touch_sales_record() returns trigger
language plpgsql set search_path = '' as $$ begin new.updated_at := now(); return new; end; $$;
create trigger sales_records_touch before update on public.sales_records
  for each row execute function public.touch_sales_record();

-- ---------------------------------------------------------------- who sees which pipeline
create function public.can_see_pipeline(pid text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.me_staff() and (
    public.is_full_access()
    or exists (select 1 from public.sales_pipelines p
               where p.id = pid and (p.visibility = 'everyone' or public.my_person() = any(p.viewers)))
  )
$$;
create function public.can_see_record(rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sales_records r where r.id = rid and public.can_see_pipeline(r.pipeline_id))
$$;
revoke execute on function public.can_see_pipeline(text), public.can_see_record(uuid) from public, anon;
grant execute on function public.can_see_pipeline(text), public.can_see_record(uuid) to authenticated;

alter table public.sales_pipelines enable row level security;
alter table public.sales_stages    enable row level security;
alter table public.sales_statuses  enable row level security;
alter table public.sales_fields    enable row level security;
alter table public.sales_records   enable row level security;
alter table public.sales_activity  enable row level security;
alter table public.sales_followups enable row level security;
alter table public.sales_views     enable row level security;

create policy read on public.sales_pipelines for select to authenticated using ((select public.can_see_pipeline(id)));
create policy shape on public.sales_pipelines for all to authenticated
  using ((select public.is_full_access())) with check ((select public.is_full_access()));

create policy read on public.sales_stages for select to authenticated using ((select public.can_see_pipeline(pipeline_id)));
create policy shape on public.sales_stages for all to authenticated
  using ((select public.is_full_access())) with check ((select public.is_full_access()));

create policy read on public.sales_statuses for select to authenticated using (
  exists (select 1 from public.sales_stages s where s.id = stage_id and (select public.can_see_pipeline(s.pipeline_id))));
create policy shape on public.sales_statuses for all to authenticated
  using ((select public.is_full_access())) with check ((select public.is_full_access()));

create policy read on public.sales_fields for select to authenticated
  using ((select public.me_staff()) and (pipeline_id is null or (select public.can_see_pipeline(pipeline_id))));
create policy shape on public.sales_fields for all to authenticated
  using ((select public.is_full_access())) with check ((select public.is_full_access()));

create policy read on public.sales_records for select to authenticated using ((select public.can_see_pipeline(pipeline_id)));
create policy add on public.sales_records for insert to authenticated
  with check ((select public.can_see_pipeline(pipeline_id)) and created_by = (select public.my_person()));
create policy work on public.sales_records for update to authenticated
  using ((select public.can_see_pipeline(pipeline_id)) and (owner = (select public.my_person()) or (select public.is_full_access())))
  with check ((select public.can_see_pipeline(pipeline_id)));
create policy remove on public.sales_records for delete to authenticated using ((select public.is_full_access()));

create policy read on public.sales_activity for select to authenticated using ((select public.can_see_record(record_id)));
create policy log on public.sales_activity for insert to authenticated
  with check ((select public.can_see_record(record_id)) and by_person = (select public.my_person()));
create policy remove on public.sales_activity for delete to authenticated
  using (by_person = (select public.my_person()) or (select public.is_full_access()));

create policy read on public.sales_followups for select to authenticated using ((select public.can_see_record(record_id)));
create policy book on public.sales_followups for insert to authenticated with check ((select public.can_see_record(record_id)));
create policy work on public.sales_followups for update to authenticated
  using ((select public.can_see_record(record_id)) and (assignee = (select public.my_person()) or created_by = (select public.my_person()) or (select public.is_full_access())));
create policy remove on public.sales_followups for delete to authenticated
  using (created_by = (select public.my_person()) or (select public.is_full_access()));

create policy read on public.sales_views for select to authenticated
  using ((select public.can_see_pipeline(pipeline_id)) and (shared or created_by = (select public.my_person())));
create policy own on public.sales_views for all to authenticated
  using (created_by = (select public.my_person()) or (select public.is_full_access()))
  with check ((select public.can_see_pipeline(pipeline_id)) and (not shared or (select public.is_full_access()) or created_by = (select public.my_person())));

alter publication supabase_realtime add table public.sales_pipelines, public.sales_stages, public.sales_statuses,
  public.sales_fields, public.sales_records, public.sales_activity, public.sales_followups, public.sales_views;

-- ---------------------------------------------------------------- a first pipeline to start from
insert into public.sales_pipelines (id, name, color, sort) values ('new-business', 'New business', '#2F6BFF', 1);
with s as (
  insert into public.sales_stages (pipeline_id, name, color, sort, outcome) values
    ('new-business', 'New lead', '#8B8F99', 1, null),
    ('new-business', 'Contacted', '#6AA2FF', 2, null),
    ('new-business', 'Qualified', '#E3AA45', 3, null),
    ('new-business', 'Won', '#4CC38A', 4, 'won'),
    ('new-business', 'Lost', '#F07167', 5, 'lost')
  returning id, name
)
insert into public.sales_statuses (stage_id, name, sort)
select s.id, x.name, x.sort from s join (values
  ('New lead', 'New', 1), ('New lead', 'Attempted', 2),
  ('Contacted', 'Talking', 1), ('Contacted', 'Call back', 2),
  ('Qualified', 'Needs proposal', 1), ('Qualified', 'Proposal sent', 2),
  ('Won', 'Paid', 1), ('Won', 'Onboarded', 2),
  ('Lost', 'Not interested', 1), ('Lost', 'No budget', 2), ('Lost', 'Unreachable', 3)
) as x(stage, name, sort) on x.stage = s.name;

-- the Sales pages in the starting roles: agents work the pipeline, leads and owners shape it
update public.roles set pages = pages || array['/sales/pipeline', '/sales/intake', '/sales/followups'] where id in ('agent', 'team-lead', 'owner');
update public.roles set pages = pages || array['/sales/stages', '/sales/builder', '/sales/settings'] where id in ('team-lead', 'owner');
