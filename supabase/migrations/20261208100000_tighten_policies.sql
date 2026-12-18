-- Quasar · security review, December 2026: close gaps in the row rules that let a signed-in
-- person act beyond their role. Each block says what was possible before.

-- ---------------------------------------------------------------- leave
-- A supervisor could insert their OWN leave already approved, though deciding on your own
-- leave is refused. Now: you request yours as pending; a supervisor books anyone else's;
-- an owner (who has nobody above them) may still book their own.
drop policy request on public.leave_requests;
create policy request on public.leave_requests for insert to authenticated
  with check (
    (person_id = (select public.my_person()) and status = 'pending')
    or ((select public.me_supervisor()) and person_id <> (select public.my_person()))
    or (select public.is_owner(public.my_person()))
  );

-- ---------------------------------------------------------------- conduct
-- Any supervisor could delete a warning or suspension recorded against themselves.
drop policy remove on public.warnings;
create policy remove on public.warnings for delete to authenticated
  using ((select public.me_supervisor()) and person_id <> (select public.my_person()));
drop policy remove on public.suspensions;
create policy remove on public.suspensions for delete to authenticated
  using ((select public.me_supervisor()) and person_id <> (select public.my_person()));

-- ---------------------------------------------------------------- sales follow-ups
-- A follow-up could be booked in another person's name.
drop policy book on public.sales_followups;
create policy book on public.sales_followups for insert to authenticated
  with check ((select public.can_see_record(record_id)) and created_by = (select public.my_person()));

-- ---------------------------------------------------------------- the old key-value stores
-- The first version's stores are read-only history now (the app reads the tables). Their
-- update rule let anyone rename an open store's key to a restricted one, and anyone could
-- create the directory store. Nobody writes them any more; staff can still read the open ones.
drop policy "staff create stores" on public.kv;
drop policy "staff update stores" on public.kv;
revoke execute on function public.kv_put(text, text, bigint) from authenticated;

-- ---------------------------------------------------------------- deals and the clock
-- The wheel pays cash for every five OB or Fish deals, and deals are self-reported. Anyone
-- could insert any number of deals dated months back, and rewrite their own clock for any
-- past day. The app only ever logs today's deal and today's (or last night's) shift, so
-- below full access the server now holds everyone to that: a deal or clock row for today or
-- yesterday only (a day of slack for night shifts and time zones), and ten deals a day.
create or replace function public.guard_own_recent() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('request.jwt.claims', true), '') = '' then return new; end if;   -- server jobs
  if public.is_full_access() then return new; end if;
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
revoke execute on function public.guard_own_recent() from public, anon, authenticated;

create trigger guard_own_recent before insert or update on public.deals
  for each row execute function public.guard_own_recent();
create trigger guard_own_recent before insert or update on public.clock_days
  for each row execute function public.guard_own_recent();

-- ---------------------------------------------------------------- limits
-- One runaway or hostile query cannot hold the database: PostgREST applies these per role.
alter role authenticated set statement_timeout = '15s';
alter role anon set statement_timeout = '3s';

-- ---------------------------------------------------------------- debt relief leads
-- Leads now carry US consumers' dates of birth, income, debts and bankruptcy status, and
-- everyone on a shared pipeline could read every one of them. Now an agent sees the leads
-- they own or took in; supervisors and full access still see the whole pipeline. The lead's
-- debts, activity and follow-ups follow the lead (can_see_record).
create or replace function public.can_see_record(rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.sales_records r
     where r.id = rid and public.can_see_pipeline(r.pipeline_id)
       and (public.me_supervisor() or public.is_full_access()
            or r.owner = public.my_person() or r.created_by = public.my_person()))
$$;
drop policy read on public.sales_records;
create policy read on public.sales_records for select to authenticated
  using ((select public.can_see_pipeline(pipeline_id))
         and ((select public.me_supervisor()) or (select public.is_full_access())
              or owner = (select public.my_person()) or created_by = (select public.my_person())));
