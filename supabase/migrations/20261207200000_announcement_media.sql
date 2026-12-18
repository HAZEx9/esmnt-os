-- Quasar · designed and built by Haze
-- Announcements: pictures, video and files, and a power that decides who may post.
--
-- * 'announce' is a new power ("Post announcements"). It sits beside the others on a role and
--   on a login's own overrides, so Admin › Users can give or take it per role or per person.
--   Only an owner may change who holds it (a trigger below; the app greys the box out too).
-- * can_announce(): owners always; with a role, the 'announce' power; with no role yet, the
--   org chart decides as for the other powers (supervisors).
-- * announcements.attachments lists the files kept in Cloud Storage under
--   announcements/<person>/<id>/<name>. The API hands out the upload and read links and
--   checks type and size; the database checks the list's shape and who posts.

-- ---------------------------------------------------------------- the power
do $$
declare c record;
begin
  for c in
    select conrelid::regclass as tbl, conname from pg_constraint
    where contype = 'c' and conrelid in ('public.roles'::regclass, 'public.profiles'::regclass)
      and pg_get_constraintdef(oid) like '%supervise%payroll%users%'
  loop
    execute format('alter table %s drop constraint %I', c.tbl, c.conname);
  end loop;
end $$;

alter table public.roles
  add constraint roles_powers_check check (powers <@ array['full', 'supervise', 'payroll', 'users', 'announce']);
alter table public.profiles
  add constraint profiles_extra_powers_check check (extra_powers <@ array['full', 'supervise', 'payroll', 'users', 'announce']),
  add constraint profiles_removed_powers_check check (removed_powers <@ array['full', 'supervise', 'payroll', 'users', 'announce']);

create or replace function public.can_announce() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(case
    when public.is_owner(public.my_person()) then true
    when public.my_powers() is not null then 'announce' = any(public.my_powers())
    else public.is_supervisor(public.my_person())
  end, false)
$$;
revoke execute on function public.can_announce() from public, anon;
grant execute on function public.can_announce() to authenticated;

-- Only an owner gives or takes 'announce', on a role or on a login. Migrations and the API's
-- own connection (no signed-in caller) are not held to it.
create or replace function public.guard_announce_power() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  before_has text[]; after_has text[];
begin
  if (select auth.uid()) is null or public.is_owner(public.my_person()) then return new; end if;
  if tg_table_name = 'roles' then
    before_has := case when tg_op = 'UPDATE' and 'announce' = any(old.powers) then array['role'] else '{}' end;
    after_has  := case when 'announce' = any(new.powers) then array['role'] else '{}' end;
  else
    before_has := case when tg_op = 'UPDATE' then
      (case when 'announce' = any(old.extra_powers) then array['extra'] else '{}' end) ||
      (case when 'announce' = any(old.removed_powers) then array['removed'] else '{}' end) else '{}' end;
    after_has :=
      (case when 'announce' = any(new.extra_powers) then array['extra'] else '{}'::text[] end) ||
      (case when 'announce' = any(new.removed_powers) then array['removed'] else '{}'::text[] end);
    if tg_op = 'INSERT' and after_has = '{}' then return new; end if;
  end if;
  if before_has is distinct from after_has then
    raise exception 'Only an owner can change who may post announcements.' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists guard_announce on public.roles;
create trigger guard_announce before insert or update of powers on public.roles
  for each row execute function public.guard_announce_power();
drop trigger if exists guard_announce on public.profiles;
create trigger guard_announce before insert or update of extra_powers, removed_powers on public.profiles
  for each row execute function public.guard_announce_power();

-- Who posts today keeps posting: roles that supervise, HR and owners get the power.
update public.roles set powers = powers || array['announce']
where not ('announce' = any(powers)) and ('supervise' = any(powers) or id in ('hr', 'owner'));

-- ---------------------------------------------------------------- attachments
alter table public.announcements
  add column if not exists attachments jsonb not null default '[]'::jsonb;
alter table public.announcements drop constraint if exists announcements_attachments_check;
alter table public.announcements add constraint announcements_attachments_check check (
  jsonb_typeof(attachments) = 'array' and jsonb_array_length(attachments) <= 10
  and not jsonb_path_exists(attachments, '$[*] ? (!(exists(@.path)) || !(exists(@.name)) || !(exists(@.type)) || !(exists(@.size)))')
);

-- ---------------------------------------------------------------- who posts
-- Posting now needs the power; a company holiday still needs a supervisor. Editing and
-- removing stay with the poster or a supervisor, and a post cannot be moved to another name.
drop policy if exists post on public.announcements;
create policy post on public.announcements for insert to authenticated
  with check (posted_by = (select public.my_person()) and (select public.can_announce())
              and (tag <> 'holiday' or (select public.me_supervisor())));
drop policy if exists edit on public.announcements;
create policy edit on public.announcements for update to authenticated
  using (posted_by = (select public.my_person()) or (select public.me_supervisor()))
  with check ((posted_by = (select public.my_person()) or (select public.me_supervisor()))
              and (tag <> 'holiday' or (select public.me_supervisor())));
