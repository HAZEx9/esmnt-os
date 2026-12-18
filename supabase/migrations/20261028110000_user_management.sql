-- Quasar · designed and built by Haze
-- Admin › Users: roles, and per-user status, device and overrides.
--
-- A role is a set of pages and a set of powers. A user (a login, one row in profiles) has a
-- role, may have pages and powers added or taken away on top of it, may be limited to mobile
-- or desktop, and may be suspended.
--
-- Enforcement:
--   * suspension   - in the database: my_person() returns nothing for a suspended login, and
--                    every policy goes through it. staff-admin also bans the login in auth.
--   * powers       - in the database: is_full_access / me_supervisor / me_file_pay read the
--                    role's powers once a user has a role; until then the org chart decides,
--                    as before. Owners always keep everything.
--   * pages, device - in the app. Pages are not tables; the data behind a page is guarded by
--                    the powers above. A server cannot reliably tell a phone from a desktop.

create table public.roles (
  id          text primary key,
  name        text not null check (length(trim(name)) > 0),
  description text not null default '',
  pages       text[] not null default '{}',
  powers      text[] not null default '{}' check (powers <@ array['full', 'supervise', 'payroll', 'users']),
  sort        int not null default 0
);

alter table public.profiles
  add column role_id          text references public.roles(id) on delete set null,
  add column status           text not null default 'active' check (status in ('active', 'suspended')),
  add column suspended_reason text not null default '',
  add column suspended_at     timestamptz,
  add column device           text not null default 'any' check (device in ('any', 'mobile', 'desktop')),
  add column extra_pages      text[] not null default '{}',
  add column removed_pages    text[] not null default '{}',
  add column extra_powers     text[] not null default '{}' check (extra_powers <@ array['full', 'supervise', 'payroll', 'users']),
  add column removed_powers   text[] not null default '{}' check (removed_powers <@ array['full', 'supervise', 'payroll', 'users']);

-- ---------------------------------------------------------------- who you are, and what you may do

-- A suspended login is nobody: every policy asks my_person(), so it gets nothing back.
create or replace function public.my_person() returns text
language sql stable security definer set search_path = '' as $$
  select person_id from public.profiles where user_id = (select auth.uid()) and status = 'active'
$$;

-- The caller's powers: their role's, plus what was added for them, minus what was taken away.
-- null when they have no role yet, which means the org chart decides as it always has.
create or replace function public.my_powers() returns text[]
language sql stable security definer set search_path = '' as $$
  select array(select unnest(r.powers || p.extra_powers) except select unnest(p.removed_powers))
  from public.profiles p join public.roles r on r.id = p.role_id
  where p.user_id = (select auth.uid()) and p.status = 'active'
$$;

create or replace function public.is_full_access() returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when public.is_owner(public.my_person()) then true
    when public.my_powers() is not null then 'full' = any(public.my_powers())
    else public.is_supervisor(public.my_person()) or public.can_file_pay(public.my_person())
  end
$$;

create or replace function public.me_supervisor() returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when public.is_owner(public.my_person()) then true
    when public.my_powers() is not null then 'supervise' = any(public.my_powers())
    else public.is_supervisor(public.my_person())
  end
$$;

create or replace function public.me_file_pay() returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when public.is_owner(public.my_person()) then true
    when public.my_powers() is not null then 'payroll' = any(public.my_powers())
    else public.can_file_pay(public.my_person())
  end
$$;

-- Managing users and roles: owners, and anyone given the 'users' power.
create function public.can_manage_users() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.is_owner(public.my_person()) or 'users' = any(coalesce(public.my_powers(), '{}')), false)
$$;

revoke execute on function public.my_powers(), public.can_manage_users() from public, anon;
grant execute on function public.my_powers(), public.can_manage_users() to authenticated;

-- ---------------------------------------------------------------- policies

alter table public.roles enable row level security;
create policy read on public.roles for select to authenticated using ((select public.me_staff()));
create policy write on public.roles for all to authenticated
  using ((select public.can_manage_users())) with check ((select public.can_manage_users()));

-- user managers see and change every login's role, status, device and overrides
create policy "user managers read" on public.profiles for select to authenticated using ((select public.can_manage_users()));
create policy "user managers change" on public.profiles for update to authenticated
  using ((select public.can_manage_users())) with check ((select public.can_manage_users()));

alter publication supabase_realtime add table public.roles, public.profiles;

-- ---------------------------------------------------------------- the starting roles
insert into public.roles (id, name, description, pages, powers, sort) values
  ('agent', 'Agent', 'Sales agents on the floor: their own day, deals, pay and leave.',
    array['/ops/today', '/ops/occupancy', '/ops/plus', '/ops/commission', '/ops/wheel', '/ops/announcements',
          '/hr/directory', '/hr/conduct', '/hr/learning', '/hr/timesheet', '/hr/leave',
          '/books/owed', '/books/docs', '/it/floor-plan', '/it/tickets', '/it/changelog', '/admin/appearance'],
    '{}', 1),
  ('team-lead', 'Team lead', 'Runs a team on the floor: approves leave and commission, sets Training and Meeting.',
    array['/ops/today', '/ops/occupancy', '/ops/plus', '/ops/commission', '/ops/wheel', '/ops/announcements',
          '/hr/directory', '/hr/conduct', '/hr/learning', '/hr/timesheet', '/hr/leave',
          '/books/owed', '/books/payroll', '/books/approvals', '/books/docs',
          '/it/floor-plan', '/it/tickets', '/it/changelog', '/admin/appearance'],
    array['full', 'supervise'], 2),
  ('hr', 'HR', 'People, conduct, leave, learning and recruitment.',
    array['/ops/today', '/ops/announcements', '/hr/directory', '/hr/conduct', '/hr/learning', '/hr/timesheet',
          '/hr/leave', '/hr/recruitment', '/hr/people', '/books/docs', '/it/changelog', '/admin/appearance'],
    array['full'], 3),
  ('payroll', 'Payroll', 'Pay, commission and the books.',
    array['/ops/today', '/ops/commission', '/hr/directory', '/hr/timesheet', '/hr/leave',
          '/books/owed', '/books/pnl', '/books/money-out', '/books/payroll', '/books/approvals', '/books/docs',
          '/it/changelog', '/admin/appearance'],
    array['full', 'payroll'], 4),
  ('it', 'IT', 'The floor plan, kit, tickets and change logs.',
    array['/ops/today', '/ops/announcements', '/hr/directory', '/it/floor-plan', '/it/tickets', '/it/changelog',
          '/admin/appearance', '/admin/apps'],
    array['full'], 5),
  ('owner', 'Owner', 'Everything, including users and roles.',
    array['/books/owed', '/books/pnl', '/books/money-out', '/books/payroll', '/books/approvals', '/books/docs',
          '/hr/directory', '/hr/conduct', '/hr/learning', '/hr/timesheet', '/hr/leave', '/hr/recruitment', '/hr/people',
          '/it/floor-plan', '/it/tickets', '/it/changelog',
          '/ops/today', '/ops/occupancy', '/ops/plus', '/ops/commission', '/ops/wheel', '/ops/announcements',
          '/admin/appearance', '/admin/apps', '/admin/shift', '/admin/data', '/admin/users'],
    array['full', 'supervise', 'payroll', 'users'], 6);
