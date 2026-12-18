-- Quasar · security plan phase 2: "full access" no longer means everything.
--   * The company books (P&L, money out, dividends, bank withdrawals) get their own power,
--     'books'. Owners always; with a role, the power; with no role, only someone marked payroll.
--     HR and IT keep running the floor but no longer read the books.
--   * With no role yet, managing someone no longer grants full access: that needs an owner,
--     a role with 'full', or the payroll mark. Team leads keep supervising their team.
--   * The powers that open everything ('full', 'users', 'books', 'announce') are given and taken
--     only by an owner, on a role or a login's overrides; moving a login onto or off a role with
--     'full', 'users' or 'books' is owner-only too.

-- ---------------------------------------------------------------- the new power
do $$ declare c record; begin
  for c in select conrelid::regclass as tbl, conname from pg_constraint
    where conrelid in ('public.roles'::regclass, 'public.profiles'::regclass) and contype = 'c'
      and pg_get_constraintdef(oid) like '%supervise%payroll%users%announce%'
  loop
    execute format('alter table %s drop constraint %I', c.tbl, c.conname);
  end loop;
end $$;
alter table public.roles
  add constraint roles_powers_check check (powers <@ array['full', 'supervise', 'payroll', 'users', 'announce', 'books']);
alter table public.profiles
  add constraint profiles_extra_powers_check check (extra_powers <@ array['full', 'supervise', 'payroll', 'users', 'announce', 'books']),
  add constraint profiles_removed_powers_check check (removed_powers <@ array['full', 'supervise', 'payroll', 'users', 'announce', 'books']);

create or replace function public.can_see_books() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(case
    when public.is_owner(public.my_person()) then true
    when public.my_powers() is not null then 'books' = any(public.my_powers())
    else (select payroll from public.people where id = public.my_person()) is true
  end, false)
$$;
revoke execute on function public.can_see_books() from public, anon;
grant execute on function public.can_see_books() to authenticated;

drop policy books on public.fin_lines;
drop policy books on public.dividends;
drop policy books on public.bank_withdrawals;
create policy books on public.fin_lines for all to authenticated
  using ((select public.can_see_books())) with check ((select public.can_see_books()));
create policy books on public.dividends for all to authenticated
  using ((select public.can_see_books())) with check ((select public.can_see_books()));
create policy books on public.bank_withdrawals for all to authenticated
  using ((select public.can_see_books())) with check ((select public.can_see_books()));

-- whoever kept the books keeps them: owners and the payroll role
update public.roles set powers = powers || array['books']
 where not ('books' = any(powers)) and id in ('owner', 'payroll');

-- ---------------------------------------------------------------- full access, no role
create or replace function public.is_full_access() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(case
    when public.is_owner(public.my_person()) then true
    when public.my_powers() is not null then 'full' = any(public.my_powers())
    else (select payroll from public.people where id = public.my_person()) is true
  end, false)
$$;

-- ---------------------------------------------------------------- only owners hand out the big powers
create or replace function public.guard_announce_power() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  big constant text[] := array['full', 'users', 'books', 'announce'];
  before_has text[] := '{}'; after_has text[] := '{}';
  old_role text[]; new_role text[];
begin
  if (select auth.uid()) is null or public.is_owner(public.my_person()) then return new; end if;
  if tg_table_name = 'roles' then
    if tg_op = 'UPDATE' then before_has := array(select unnest(old.powers) intersect select unnest(big)); end if;
    after_has := array(select unnest(new.powers) intersect select unnest(big));
  else
    if tg_op = 'UPDATE' then
      before_has := array(select 'x:' || unnest(old.extra_powers) intersect select 'x:' || unnest(big))
                 || array(select 'r:' || unnest(old.removed_powers) intersect select 'r:' || unnest(big));
      old_role := (select powers from public.roles where id = old.role_id);
    end if;
    after_has := array(select 'x:' || unnest(new.extra_powers) intersect select 'x:' || unnest(big))
              || array(select 'r:' || unnest(new.removed_powers) intersect select 'r:' || unnest(big));
    new_role := (select powers from public.roles where id = new.role_id);
    -- moving a login onto (or off) a role that carries a big power is a grant too
    if new.role_id is distinct from (case when tg_op = 'UPDATE' then old.role_id end)
       and (coalesce(new_role, '{}') && array['full', 'users', 'books'] or coalesce(old_role, '{}') && array['full', 'users', 'books']) then
      raise exception 'Only an owner can give or take a role that runs the floor, manages users or keeps the books.'
        using errcode = '42501';
    end if;
  end if;
  if (select array_agg(x order by x) from unnest(before_has) x) is distinct from (select array_agg(x order by x) from unnest(after_has) x) then
    raise exception 'Only an owner can give or take the powers to run the floor, manage users, keep the books or post announcements.'
      using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists guard_announce on public.profiles;
create trigger guard_announce before insert or update of extra_powers, removed_powers, role_id on public.profiles
  for each row execute function public.guard_announce_power();
