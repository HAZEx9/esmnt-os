-- ESMNT OS · built on Quasar by Haze
-- Running on Supabase itself, not behind the Google Cloud gateway. What the gateway did in code,
-- the database does here:
--
-- 1. Two-step sign-in is required. A Supabase session that has only a password (aal1) reaches
--    nothing but its own profile and the "I changed my password" call, which is exactly what the
--    app needs to walk someone through setting up their authenticator. Every rule in the
--    database goes through my_person(), my_powers() or handles_dept(), so changing those three
--    is enough. settings.require_two_step = false is the emergency off switch (owners only).
--    Tokens with no aal claim at all (the old gateway's) are left to the gateway, as before.
-- 2. Files on announcements live in a Supabase Storage bucket with the same limits: posters
--    upload, all staff read, the poster or a supervisor removes.
-- 3. The nightly data clean-up runs with pg_cron (06:30 Amman, 03:30 UTC) where it is available.

-- ---------------------------------------------------------------- 1. two-step sign-in
alter table public.settings add column if not exists require_two_step boolean not null default true;

create or replace function public.two_step_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') <> 'aal1'
      or not coalesce((select s.require_two_step from public.settings s limit 1), true)
$$;
revoke execute on function public.two_step_ok() from public, anon;
grant execute on function public.two_step_ok() to authenticated;

create or replace function public.my_person() returns text
language sql stable security definer set search_path = '' as $$
  select person_id from public.profiles
   where user_id = (select auth.uid()) and status = 'active' and public.two_step_ok()
$$;

create or replace function public.my_powers() returns text[]
language sql stable security definer set search_path = '' as $$
  select array(select unnest(r.powers || p.extra_powers) except select unnest(p.removed_powers))
  from public.profiles p join public.roles r on r.id = p.role_id
  where p.user_id = (select auth.uid()) and p.status = 'active' and public.two_step_ok()
$$;

create or replace function public.handles_dept(d text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_full_access()
    or exists (select 1 from public.profiles p
               where p.user_id = (select auth.uid()) and p.status = 'active' and p.role_id = d and public.two_step_ok())
$$;

-- only an owner may switch two-step off for everyone
create or replace function public.guard_two_step_switch() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.require_two_step is distinct from old.require_two_step
     and (select auth.uid()) is not null and not public.is_owner(public.my_person()) then
    raise exception 'Only an owner can change whether two-step sign-in is required.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists guard_two_step_switch on public.settings;
create trigger guard_two_step_switch before update on public.settings
  for each row execute function public.guard_two_step_switch();

-- ---------------------------------------------------------------- 2. announcement files
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('announcements', 'announcements', false, 200 * 1024 * 1024, array[
  'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/heic', 'image/heif',
  'video/mp4', 'video/webm', 'video/quicktime',
  'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain', 'text/csv', 'application/zip', 'application/x-zip-compressed'])
on conflict (id) do nothing;

-- the path is <poster's person id>/<random id>/<file name>, so the folder says whose it is
create policy "staff read announcement files" on storage.objects for select to authenticated
  using (bucket_id = 'announcements' and (select public.me_staff()));
create policy "posters upload announcement files" on storage.objects for insert to authenticated
  with check (bucket_id = 'announcements' and (select public.can_announce())
              and (storage.foldername(name))[1] = (select public.my_person()));
create policy "poster or supervisor removes announcement files" on storage.objects for delete to authenticated
  using (bucket_id = 'announcements'
         and ((storage.foldername(name))[1] = (select public.my_person()) or (select public.me_supervisor()) or (select public.is_full_access())));

-- ---------------------------------------------------------------- 3. nightly clean-up
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('esmnt-retention', '30 3 * * *', 'select public.run_retention()');
  end if;
end $$;

-- ---------------------------------------------------------------- 4. pending logins carry a role
-- so the first owner (supabase/esmnt/first_owner.sql) and anyone added ahead of their login
-- land with the right role the moment the login is created
alter table public.pending_links add column if not exists role_id text references public.roles(id);

create or replace function public.link_pending_login() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pid text; rid text;
begin
  select person_id, role_id into pid, rid from public.pending_links where email = lower(new.email);
  if pid is not null then
    insert into public.profiles (user_id, person_id, email, role_id)
    values (new.id, pid, lower(new.email), rid)
    on conflict do nothing;
    delete from public.pending_links where email = lower(new.email);
  end if;
  return new;
end;
$$;
revoke execute on function public.link_pending_login() from public, anon, authenticated;

-- ---------------------------------------------------------------- 5. signing a login out everywhere
-- staff-admin calls this after a password reset, a suspension or a two-step reset
create or replace function public.end_sessions(uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.sessions where user_id = uid;
end $$;
revoke execute on function public.end_sessions(uuid) from public, anon, authenticated;
grant execute on function public.end_sessions(uuid) to service_role;

-- ---------------------------------------------------------------- 6. website forms (intake function)
-- The intake edge function reads and writes the spam counters through these two, as the
-- service role; the intake schema itself stays closed to the API.
create or replace function public.intake_limited(p_form text, p_ip text, per_hour int, per_day int, all_per_hour int)
returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) filter (where ip_hash = p_ip and form = p_form and at > now() - interval '1 hour' and outcome <> 'refused') >= per_hour
      or count(*) filter (where ip_hash = p_ip and form = p_form and at > now() - interval '1 day' and outcome <> 'refused') >= per_day
      or count(*) filter (where at > now() - interval '1 hour') >= all_per_hour
    from intake.hits where at > now() - interval '1 day'
$$;
create or replace function public.intake_hit(p_form text, p_ip text, p_outcome text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into intake.hits (ip_hash, form, outcome) values (p_ip, p_form, p_outcome);
  if random() < 0.02 then delete from intake.hits where at < now() - interval '8 days'; end if;
end $$;
revoke execute on function public.intake_limited(text, text, int, int, int), public.intake_hit(text, text, text) from public, anon, authenticated;
grant execute on function public.intake_limited(text, text, int, int, int), public.intake_hit(text, text, text) to service_role;
