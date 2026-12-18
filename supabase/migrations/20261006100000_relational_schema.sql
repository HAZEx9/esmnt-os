-- Quasar · designed and built by Haze
-- QUASAR v2: one table per kind of record, each with its own row-level security, replacing
-- the one-row-per-store kv table. Times are local "HH:MM" wall-clock values (the floor is
-- in one place); a shift's records are filed under the date the shift started.

-- ============================================================ people and permissions
create table public.shifts (
  id         text primary key,
  name       text not null,
  start_time time not null,
  end_time   time not null,
  sort       int  not null default 0
);

create table public.people (
  id          text primary key,
  name        text not null check (length(trim(name)) > 0),
  alias       text,
  title       text,
  manager_id  text references public.people(id) on delete set null,
  shift_id    text references public.shifts(id) on delete set null,
  badge       text,
  email       text,
  phone       text,
  dob         date,
  start_date  date,
  note        text,
  payroll     boolean,                       -- null: follows supervision
  owner       boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (manager_id is null or manager_id <> id)
);

-- Company-wide settings: one row.
create table public.settings (
  id            boolean primary key default true check (id),
  grace_min     int     not null default 15 check (grace_min >= 0),
  late_penalty  numeric not null default 1 check (late_penalty >= 0),
  fx_jod_per_usd numeric not null default 0.709 check (fx_jod_per_usd >= 0.001),
  hidden_groups text[]  not null default '{}'
);

create or replace function public.my_person() returns text
language sql stable security definer set search_path = '' as $$
  select person_id from public.profiles where user_id = (select auth.uid())
$$;

create function public.is_owner(pid text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select owner from public.people where id = pid), false)
$$;
create function public.is_supervisor(pid text) returns boolean
language sql stable security definer set search_path = '' as $$
  select pid is not null and (public.is_owner(pid) or exists (select 1 from public.people where manager_id = pid))
$$;
create function public.can_file_pay(pid text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case (select payroll from public.people where id = pid)
    when true then true when false then false else public.is_supervisor(pid) end
$$;
create function public.manager_of(pid text) returns text
language sql stable security definer set search_path = '' as $$
  select manager_id from public.people where id = pid
$$;

-- Shorthands for the caller.
create function public.me_staff() returns boolean language sql stable set search_path = '' as $$ select public.my_person() is not null $$;
create function public.me_supervisor() returns boolean language sql stable set search_path = '' as $$ select public.is_supervisor(public.my_person()) $$;
create function public.me_file_pay() returns boolean language sql stable set search_path = '' as $$ select public.can_file_pay(public.my_person()) $$;
create or replace function public.is_full_access() returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_supervisor(public.my_person()) or public.can_file_pay(public.my_person())
$$;

-- Only an owner may make or unmake an owner, and never unmake themselves.
create function public.guard_owner_flag() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (tg_op = 'INSERT' and new.owner) or (tg_op = 'UPDATE' and new.owner is distinct from old.owner) then
    if coalesce(current_setting('request.jwt.claims', true), '') <> '' then   -- not the service role
      if not public.is_owner(public.my_person()) then
        raise exception 'only an owner can change who is an owner' using errcode = '42501';
      end if;
      if tg_op = 'UPDATE' and old.id = public.my_person() and not new.owner then
        raise exception 'you cannot remove your own owner role' using errcode = '42501';
      end if;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger people_owner_guard before insert or update on public.people
  for each row execute function public.guard_owner_flag();

-- ============================================================ the floor plan
create table public.desks (
  id        text primary key,
  name      text not null,
  x         numeric not null,
  y         numeric not null,
  profile   text not null default 'agent' check (profile in ('agent', 'office', 'reception')),
  agent_id  text references public.people(id) on delete set null,
  note      text not null default ''
);
create table public.desk_items (
  desk_id text not null references public.desks(id) on delete cascade,
  item    text not null,
  status  text not null default 'new' check (status in ('new', 'ok', 'miss', 'bad')),
  serial  text not null default '',
  primary key (desk_id, item)
);

-- ============================================================ time
create table public.clock_days (
  person_id    text not null references public.people(id) on delete cascade,
  day          date not null,                       -- the date the shift started
  clock_in     time,
  clock_out    time,
  manual_break int  not null default 75 check (manual_break >= 0),
  updated_at   timestamptz not null default now(),
  updated_by   text references public.people(id) on delete set null,
  primary key (person_id, day)
);
create table public.breaks (
  person_id     text not null,
  day           date not null,
  kind          text not null check (kind in ('rr', 'b1', 'b2', 'lunch')),
  used_min      int  not null default 0 check (used_min >= 0),
  running_since time,
  primary key (person_id, day, kind),
  foreign key (person_id, day) references public.clock_days(person_id, day) on delete cascade
);
-- Training and meeting time, set by a supervisor. One row per kind per day, so both kinds
-- can be logged on the same day.
create table public.away (
  person_id     text not null,
  day           date not null,
  kind          text not null check (kind in ('training', 'meeting')),
  used_min      int  not null default 0 check (used_min >= 0),
  running_since time,
  set_by        text references public.people(id) on delete set null,
  primary key (person_id, day, kind),
  foreign key (person_id, day) references public.clock_days(person_id, day) on delete cascade
);
create table public.leave_requests (
  id          uuid primary key default gen_random_uuid(),
  person_id   text not null references public.people(id) on delete cascade,
  type        text not null check (type in ('annual','sick','maternity','paternity','pilgrimage','education','study','childcare','unpaid')),
  from_date   date not null,
  to_date     date not null check (to_date >= from_date),
  days        numeric not null check (days >= 0),
  note        text not null default '',
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_by  text references public.people(id) on delete set null,
  decided_by  text references public.people(id) on delete set null,
  created_at  timestamptz not null default now(),
  decided_at  timestamptz
);
create table public.saturdays (
  person_id text not null references public.people(id) on delete cascade,
  day       date not null,
  primary key (person_id, day)
);

-- ============================================================ sales
create table public.deals (
  id          uuid primary key default gen_random_uuid(),
  person_id   text not null references public.people(id) on delete cascade,
  day         date not null,
  nth         int  not null check (nth between 1 and 10),
  deal_ref    text not null unique,
  client      text not null,
  title       text not null default '',
  type        text not null check (type in ('IB', 'OB', 'Referral', 'OCC', 'Fish')),
  fished_from text references public.people(id) on delete set null,
  note        text not null default '',
  tags        text[] not null default '{}',
  gif         text not null default '',
  created_at  timestamptz not null default now(),
  check (type <> 'Fish' or (fished_from is not null and fished_from <> person_id))
);
create table public.spins (
  id         uuid primary key default gen_random_uuid(),
  person_id  text not null references public.people(id) on delete cascade,
  prize      text not null,
  created_at timestamptz not null default now()
);

-- ============================================================ pay
create table public.base_pay (
  person_id   text primary key references public.people(id) on delete cascade,
  monthly_jod numeric not null default 0 check (monthly_jod >= 0)
);
create table public.commission_filings (
  id          uuid primary key default gen_random_uuid(),
  person_id   text not null references public.people(id) on delete cascade,
  period      text not null check (period ~ '^\d{4}-\d{2}$'),
  deals       int not null check (deals >= 0),
  rate_usd    numeric not null,
  amount_usd  numeric not null,
  label       text not null,
  status      text not null check (status in ('pending', 'approved', 'rejected')),
  filed_by    text references public.people(id) on delete set null,
  decided_by  text references public.people(id) on delete set null,
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  unique (person_id, period)
);

-- ============================================================ conduct
create table public.warnings (
  id         uuid primary key default gen_random_uuid(),
  person_id  text not null references public.people(id) on delete cascade,
  day        date not null default current_date,
  kind       text not null check (kind in ('verbal', 'written')),
  reason     text not null,
  issued_by  text references public.people(id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.suspensions (
  id         uuid primary key default gen_random_uuid(),
  person_id  text not null references public.people(id) on delete cascade,
  from_date  date not null,
  to_date    date not null check (to_date >= from_date),
  reason     text not null,
  imposed_by text references public.people(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ============================================================ learning
create table public.courses (
  id         text primary key default ('c-' || gen_random_uuid()),
  name       text not null,
  detail     text not null default '',
  body       text not null default '',
  minutes    int  not null default 60 check (minutes >= 5),
  kind       text not null default 'core' check (kind in ('core', 'product', 'compliance', 'skills')),
  mandatory  boolean not null default false,
  quiz       text,                               -- built-in course game, e.g. 'welcome'
  created_by text references public.people(id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.course_assignments (
  id          uuid primary key default gen_random_uuid(),
  person_id   text not null references public.people(id) on delete cascade,
  course_id   text not null references public.courses(id) on delete cascade,
  due         date,
  status      text not null default 'assigned' check (status in ('assigned', 'started', 'done')),
  assigned_by text references public.people(id) on delete set null,
  created_at  timestamptz not null default now(),
  done_at     timestamptz
);
create table public.course_progress (
  person_id     text not null references public.people(id) on delete cascade,
  course_id     text not null references public.courses(id) on delete cascade,
  cleared       jsonb not null default '{}',
  accuracy      jsonb not null default '{}',
  boss          boolean not null default false,
  boss_accuracy int,
  primary key (person_id, course_id)
);

-- ============================================================ notices
create table public.announcements (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  body         text not null default '',
  tag          text not null default 'info' check (tag in ('info', 'holiday', 'policy', 'event', 'urgent')),
  pinned       boolean not null default false,
  holiday_from date,
  holiday_to   date,
  posted_by    text references public.people(id) on delete set null,
  created_at   timestamptz not null default now(),
  check ((tag = 'holiday') = (holiday_from is not null)),
  check (holiday_to is null or holiday_to >= holiday_from)
);
create table public.tickets (
  id         uuid primary key default gen_random_uuid(),
  created_by text not null references public.people(id) on delete cascade,
  desk_id    text references public.desks(id) on delete set null,
  subject    text not null,
  body       text not null default '',
  priority   text not null default 'normal' check (priority in ('normal', 'high')),
  status     text not null default 'open' check (status in ('open', 'working', 'done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  recipient  text not null references public.people(id) on delete cascade,
  kind       text not null,
  title      text not null,
  body       text not null default '',
  goto       text not null default '',
  read       boolean not null default false,
  created_at timestamptz not null default now()
);

-- ============================================================ the company books
create table public.fin_lines (
  id         uuid primary key default gen_random_uuid(),
  day        date not null,
  kind       text not null check (kind in ('income', 'expense')),
  category   text not null,
  vendor     text not null default '',
  note       text not null default '',
  amount_jod numeric not null check (amount_jod > 0),
  created_by text references public.people(id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.dividends (
  period       text primary key check (period ~ '^\d{4}-\d{2}$'),
  declared_jod numeric not null check (declared_jod >= 0)
);
create table public.bank_withdrawals (
  id         uuid primary key default gen_random_uuid(),
  day        date not null default current_date,
  amount_jod numeric not null check (amount_jod > 0),
  note       text not null default '',
  created_by text references public.people(id) on delete set null,
  created_at timestamptz not null default now()
);

create index on public.deals (person_id, day);
create index on public.deals (day);
create index on public.clock_days (day);
create index on public.leave_requests (person_id, from_date);
create index on public.notifications (recipient, created_at desc);
create index on public.commission_filings (period);
create index on public.course_assignments (person_id);

-- ============================================================ row-level security
alter table public.shifts enable row level security;
alter table public.people enable row level security;
alter table public.settings enable row level security;
alter table public.desks enable row level security;
alter table public.desk_items enable row level security;
alter table public.clock_days enable row level security;
alter table public.breaks enable row level security;
alter table public.away enable row level security;
alter table public.leave_requests enable row level security;
alter table public.saturdays enable row level security;
alter table public.deals enable row level security;
alter table public.spins enable row level security;
alter table public.base_pay enable row level security;
alter table public.commission_filings enable row level security;
alter table public.warnings enable row level security;
alter table public.suspensions enable row level security;
alter table public.courses enable row level security;
alter table public.course_assignments enable row level security;
alter table public.course_progress enable row level security;
alter table public.announcements enable row level security;
alter table public.tickets enable row level security;
alter table public.notifications enable row level security;
alter table public.fin_lines enable row level security;
alter table public.dividends enable row level security;
alter table public.bank_withdrawals enable row level security;

-- Company reference data: everyone signed in reads it; full floor access changes it.
create policy read on public.shifts   for select to authenticated using ((select public.me_staff()));
create policy write on public.shifts  for all to authenticated using ((select public.is_full_access())) with check ((select public.is_full_access()));
create policy read on public.people   for select to authenticated using ((select public.me_staff()));
create policy write on public.people  for all to authenticated using ((select public.is_full_access())) with check ((select public.is_full_access()));
create policy read on public.settings for select to authenticated using ((select public.me_staff()));
create policy write on public.settings for update to authenticated using ((select public.is_full_access())) with check ((select public.is_full_access()));
create policy read on public.desks    for select to authenticated using ((select public.me_staff()));
create policy write on public.desks   for all to authenticated using ((select public.is_full_access())) with check ((select public.is_full_access()));
create policy read on public.desk_items  for select to authenticated using ((select public.me_staff()));
create policy write on public.desk_items for all to authenticated using ((select public.is_full_access())) with check ((select public.is_full_access()));
create policy read on public.saturdays   for select to authenticated using ((select public.me_staff()));
create policy write on public.saturdays  for all to authenticated using ((select public.is_full_access())) with check ((select public.is_full_access()));

-- Time. The whole floor's status is visible (occupancy, the two-off-the-floor rule).
-- You punch your own clock; full floor access may correct anyone's.
create policy read on public.clock_days for select to authenticated using ((select public.me_staff()));
create policy own_or_correct on public.clock_days for all to authenticated
  using (person_id = (select public.my_person()) or (select public.is_full_access()))
  with check (person_id = (select public.my_person()) or (select public.is_full_access()));
-- Nobody runs a break under someone else's name.
create policy read on public.breaks for select to authenticated using ((select public.me_staff()));
create policy own on public.breaks for all to authenticated
  using (person_id = (select public.my_person())) with check (person_id = (select public.my_person()));
-- Training and meeting are set by a supervisor or payroll.
create policy read on public.away for select to authenticated using ((select public.me_staff()));
create policy set_by_lead on public.away for all to authenticated
  using ((select public.is_full_access())) with check ((select public.is_full_access()));

-- Leave: you see yours, supervisors see everyone's. You request your own; a supervisor may
-- book for anyone. Only a supervisor decides, and never on their own.
create policy read on public.leave_requests for select to authenticated
  using (person_id = (select public.my_person()) or (select public.me_supervisor()));
create policy request on public.leave_requests for insert to authenticated
  with check ((person_id = (select public.my_person()) and status = 'pending') or (select public.me_supervisor()));
create policy decide on public.leave_requests for update to authenticated
  using ((select public.me_supervisor()) and person_id <> (select public.my_person()))
  with check ((select public.me_supervisor()) and person_id <> (select public.my_person()));
create policy withdraw on public.leave_requests for delete to authenticated
  using ((person_id = (select public.my_person()) and status = 'pending') or (select public.me_supervisor()));

-- Closes and spins: everyone sees the leaderboard; you log only your own.
create policy read on public.deals for select to authenticated using ((select public.me_staff()));
create policy own on public.deals for insert to authenticated with check (person_id = (select public.my_person()));
create policy correct on public.deals for delete to authenticated using ((select public.is_full_access()));
create policy read on public.spins for select to authenticated using ((select public.me_staff()));
create policy own on public.spins for insert to authenticated with check (person_id = (select public.my_person()));

-- Pay: you see your own; payroll sees everyone's and sets basic pay.
create policy read on public.base_pay for select to authenticated
  using (person_id = (select public.my_person()) or (select public.me_file_pay()) or (select public.is_full_access()));
create policy write on public.base_pay for all to authenticated
  using ((select public.me_file_pay())) with check ((select public.me_file_pay()));
create policy read on public.commission_filings for select to authenticated
  using (person_id = (select public.my_person()) or filed_by = (select public.my_person()) or (select public.is_full_access()));
create policy file on public.commission_filings for insert to authenticated
  with check ((select public.me_file_pay()) and filed_by = (select public.my_person())
              and (status = 'pending' or public.manager_of(filed_by) is null));
-- Only the filer's own manager decides.
create policy decide on public.commission_filings for update to authenticated
  using (public.manager_of(filed_by) = (select public.my_person()))
  with check (public.manager_of(filed_by) = (select public.my_person()));
create policy withdraw on public.commission_filings for delete to authenticated
  using ((filed_by = (select public.my_person()) and status = 'pending') or (select public.me_file_pay()));

-- Conduct: yours to read; a supervisor records it, never on themselves.
create policy read on public.warnings for select to authenticated
  using (person_id = (select public.my_person()) or (select public.is_full_access()));
create policy record on public.warnings for insert to authenticated
  with check ((select public.me_supervisor()) and person_id <> (select public.my_person()));
create policy remove on public.warnings for delete to authenticated using ((select public.me_supervisor()));
create policy read on public.suspensions for select to authenticated
  using (person_id = (select public.my_person()) or (select public.is_full_access()));
create policy record on public.suspensions for insert to authenticated
  with check ((select public.me_supervisor()) and person_id <> (select public.my_person()));
create policy remove on public.suspensions for delete to authenticated using ((select public.me_supervisor()));

-- Learning: the catalogue is open; leads build it and assign; you mark your own progress.
create policy read on public.courses for select to authenticated using ((select public.me_staff()));
create policy write on public.courses for all to authenticated using ((select public.is_full_access())) with check ((select public.is_full_access()));
create policy read on public.course_assignments for select to authenticated
  using (person_id = (select public.my_person()) or (select public.is_full_access()));
create policy assign on public.course_assignments for insert to authenticated with check ((select public.is_full_access()));
create policy progress on public.course_assignments for update to authenticated
  using (person_id = (select public.my_person()) or (select public.is_full_access()))
  with check (person_id = (select public.my_person()) or (select public.is_full_access()));
create policy unassign on public.course_assignments for delete to authenticated using ((select public.is_full_access()));
create policy read on public.course_progress for select to authenticated
  using (person_id = (select public.my_person()) or (select public.is_full_access()));
create policy own on public.course_progress for all to authenticated
  using (person_id = (select public.my_person())) with check (person_id = (select public.my_person()));

-- Announcements: anyone posts; only a supervisor posts a company holiday; the poster or a
-- supervisor edits or removes.
create policy read on public.announcements for select to authenticated using ((select public.me_staff()));
create policy post on public.announcements for insert to authenticated
  with check (posted_by = (select public.my_person()) and (tag <> 'holiday' or (select public.me_supervisor())));
create policy edit on public.announcements for update to authenticated
  using (posted_by = (select public.my_person()) or (select public.me_supervisor()))
  with check (tag <> 'holiday' or (select public.me_supervisor()));
create policy remove on public.announcements for delete to authenticated
  using (posted_by = (select public.my_person()) or (select public.me_supervisor()));

-- Tickets: raise your own; IT (full access) works them; withdraw your own while open.
create policy read on public.tickets for select to authenticated
  using (created_by = (select public.my_person()) or (select public.is_full_access()));
create policy raise on public.tickets for insert to authenticated with check (created_by = (select public.my_person()));
create policy work on public.tickets for update to authenticated using ((select public.is_full_access())) with check ((select public.is_full_access()));
create policy withdraw on public.tickets for delete to authenticated
  using ((created_by = (select public.my_person()) and status = 'open') or (select public.is_full_access()));

-- Notifications: anyone's action can notify anyone; only the recipient reads or clears.
create policy read on public.notifications for select to authenticated using (recipient = (select public.my_person()));
create policy send on public.notifications for insert to authenticated with check ((select public.me_staff()));
create policy mark on public.notifications for update to authenticated
  using (recipient = (select public.my_person())) with check (recipient = (select public.my_person()));
create policy clear on public.notifications for delete to authenticated using (recipient = (select public.my_person()));

-- The books: full floor access only.
create policy books on public.fin_lines for all to authenticated using ((select public.is_full_access())) with check ((select public.is_full_access()));
create policy books on public.dividends for all to authenticated using ((select public.is_full_access())) with check ((select public.is_full_access()));
create policy books on public.bank_withdrawals for all to authenticated using ((select public.is_full_access())) with check ((select public.is_full_access()));

-- Helpers are for policies and the caller's own identity; keep them away from anon.
revoke execute on function public.is_owner(text), public.is_supervisor(text), public.can_file_pay(text),
  public.manager_of(text), public.me_staff(), public.me_supervisor(), public.me_file_pay() from public, anon;
grant execute on function public.is_owner(text), public.is_supervisor(text), public.can_file_pay(text),
  public.manager_of(text), public.me_staff(), public.me_supervisor(), public.me_file_pay() to authenticated;
revoke execute on function public.guard_owner_flag() from public, anon, authenticated;

-- live updates
alter publication supabase_realtime add table public.people, public.clock_days, public.breaks, public.away,
  public.deals, public.spins, public.notifications, public.announcements, public.leave_requests,
  public.tickets, public.commission_filings, public.desks, public.desk_items;

-- ============================================================ starting data
insert into public.shifts (id, name, start_time, end_time, sort) values
  ('a', 'Shift A', '16:00', '01:00', 1), ('b', 'Shift B', '18:00', '03:00', 2), ('c', 'Shift C', '20:00', '05:00', 3);
insert into public.settings default values;

-- Carry over what the first version already holds: the directory, the course catalogue and
-- notifications.
insert into public.people (id, name, alias, title, manager_id, shift_id, badge, email, phone, dob, start_date, note, payroll, owner)
select p->>'id', p->>'name', nullif(p->>'alias', ''), nullif(p->>'title', ''), null,
       case when p->>'shift' in ('a', 'b', 'c') then p->>'shift' else 'a' end,
       nullif(p->>'badge', ''), nullif(p->>'email', ''), nullif(p->>'phone', ''),
       nullif(p->>'dob', '')::date, nullif(p->>'start', '')::date, nullif(p->>'note', ''),
       case p->>'payroll' when 'true' then true when 'false' then false end,
       coalesce((p->>'owner')::boolean, false)
from public.kv, jsonb_array_elements(value::jsonb) p where key = 'floorplan:people:v2';
update public.people t set manager_id = nullif(p->>'mgr', '')
from public.kv, jsonb_array_elements(value::jsonb) p
where key = 'floorplan:people:v2' and t.id = p->>'id' and nullif(p->>'mgr', '') in (select id from public.people);

insert into public.courses (id, name, detail, body, minutes, kind, mandatory, quiz, created_by)
select c->>'id', c->>'name', coalesce(c->>'detail', ''), coalesce(c->>'body', ''), coalesce((c->>'mins')::int, 60),
       coalesce(c->>'kind', 'core'), coalesce((c->>'mandatory')::boolean, false), c->>'quiz',
       nullif(c->>'by', '')
from public.kv, jsonb_array_elements((value::jsonb)->'courses') c where key = 'floorplan:lnd:v1'
  and (nullif(c->>'by', '') is null or nullif(c->>'by', '') in (select id from public.people));

insert into public.notifications (recipient, kind, title, body, goto, read, created_at)
select n->>'to', n->>'kind', n->>'title', coalesce(n->>'body', ''), coalesce(n->>'goto', ''),
       coalesce((n->>'read')::boolean, false), to_timestamp((n->>'at')::bigint / 1000.0)
from public.kv, jsonb_array_elements(value::jsonb) n where key = 'floorplan:notif:v1'
  and n->>'to' in (select id from public.people);
