-- Quasar · the last two "too much access" gaps from the security review.
--
-- 1. The API no longer connects as `postgres` (which owns every table and passes every row rule).
--    It connects as `quasar_gateway`, which may do exactly what server.mjs and intake.mjs do:
--    read profiles, people and roles; create, reset and remove logins; take in website forms.
--    Its password is set outside this file (Secret Manager `quasar-gateway-db-password`).
--    The live-update triggers that the API used to create at start-up (gcp/api/live.sql) are now
--    run by gcp/db/setup.mjs after migrations, as the owner.
--
-- 2. Team leads no longer run the whole floor. The 'Team lead' role loses 'full' and keeps
--    'supervise'; what a team lead needs for their own team (setting Training and Meeting,
--    correcting clocks and deals, assigning Saturdays and courses) is granted for the people who
--    report to them, not for everyone. HR, applicants, the books, IT and logins stay with 'full'.

-- ---------------------------------------------------------------- 1. the API's own database role
do $$ begin
  if not exists (select from pg_roles where rolname = 'quasar_gateway') then
    create role quasar_gateway login noinherit;
  end if;
end $$;

grant usage on schema public, auth, intake to quasar_gateway;
grant select on public.people, public.roles to quasar_gateway;
grant select, insert, update on public.profiles to quasar_gateway;
grant select, insert, delete on auth.users to quasar_gateway;
grant insert on public.applications, public.application_events, public.website_messages to quasar_gateway;
grant select, insert, delete on intake.hits to quasar_gateway;
grant usage, select on all sequences in schema public to quasar_gateway;

-- the row rules apply to it too: it gets exactly these
create policy gateway_read on public.people   for select to quasar_gateway using (true);
create policy gateway_read on public.roles    for select to quasar_gateway using (true);
create policy gateway_read on public.profiles for select to quasar_gateway using (true);
create policy gateway_add  on public.profiles for insert to quasar_gateway with check (true);
create policy gateway_mark on public.profiles for update to quasar_gateway using (true) with check (true);
create policy gateway_intake on public.applications       for insert to quasar_gateway with check (true);
create policy gateway_intake on public.application_events for insert to quasar_gateway with check (true);
create policy gateway_intake on public.website_messages   for insert to quasar_gateway with check (true);

-- ---------------------------------------------------------------- 2. team leads
update public.roles set powers = array_remove(powers, 'full') where id = 'team-lead';

-- someone who reports to the caller (their team), for team-scoped rules
create or replace function public.leads_team_of(pid text) returns boolean
language sql stable security definer set search_path = '' as $$
  select pid is not null and pid <> coalesce(public.my_person(), '')
     and public.me_supervisor() and public.manager_of(pid) = public.my_person()
$$;
revoke execute on function public.leads_team_of(text) from public, anon;
grant execute on function public.leads_team_of(text) to authenticated;

drop policy set_by_lead on public.away;
create policy set_by_lead on public.away for all to authenticated
  using ((select public.is_full_access()) or public.leads_team_of(person_id))
  with check ((select public.is_full_access()) or public.leads_team_of(person_id));

drop policy own_or_correct on public.clock_days;
create policy own_or_correct on public.clock_days for all to authenticated
  using (person_id = (select public.my_person()) or (select public.is_full_access()) or public.leads_team_of(person_id))
  with check (person_id = (select public.my_person()) or (select public.is_full_access()) or public.leads_team_of(person_id));

drop policy write on public.saturdays;
create policy write on public.saturdays for all to authenticated
  using ((select public.is_full_access()) or public.leads_team_of(person_id))
  with check ((select public.is_full_access()) or public.leads_team_of(person_id));

drop policy correct on public.deals;
create policy correct on public.deals for delete to authenticated
  using ((select public.is_full_access()) or public.leads_team_of(person_id));

drop policy assign on public.course_assignments;
create policy assign on public.course_assignments for insert to authenticated
  with check ((select public.is_full_access()) or public.leads_team_of(person_id));
drop policy unassign on public.course_assignments;
create policy unassign on public.course_assignments for delete to authenticated
  using ((select public.is_full_access()) or public.leads_team_of(person_id));

-- a team lead corrects their team's earlier days too (never their own)
create or replace function public.guard_own_recent() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('request.jwt.claims', true), '') = '' then return new; end if;
  if public.is_full_access() or public.leads_team_of(new.person_id) then return new; end if;
  if new.day < current_date - 1 or new.day > current_date + 1 then
    raise exception 'Only today''s entries can be made here; ask your supervisor to correct an earlier day.'
      using errcode = '42501';
  end if;
  if tg_table_name = 'deals' and tg_op = 'INSERT'
     and (select count(*) from public.deals where person_id = new.person_id and day = new.day) >= 10 then
    raise exception 'Ten deals a day is the most that can be logged.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and (old.day < current_date - 1) then
    raise exception 'Only today''s entries can be changed here; ask your supervisor.' using errcode = '42501';
  end if;
  return new;
end
$$;
