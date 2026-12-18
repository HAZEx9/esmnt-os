-- Quasar · designed and built by Haze
-- QUASAR, Phase 2 step A: the app's stores, shared, behind sign-in.
-- Applied to project jttbxusbudstygrfylcc on 2026-10-05.

-- One row per store, holding exactly the string the app writes. version moves on every
-- write so two people saving the same store at once can be detected and merged.
create table public.kv (
  key        text primary key,
  value      text not null,
  version    bigint not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

-- Which person in the HR directory a login belongs to.
create table public.profiles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  person_id  text not null unique,
  email      text,
  created_at timestamptz not null default now()
);

alter table public.kv enable row level security;
alter table public.profiles enable row level security;

-- The person the caller signs in as, or null for a login not linked to anyone.
create function public.my_person() returns text
language sql stable security definer set search_path = '' as $$
  select person_id from public.profiles where user_id = (select auth.uid())
$$;

-- Same rule as the app's fullFloorAccess(): somebody reports to you, or you hold the
-- payroll right. Read from the shared directory itself.
create function public.is_full_access() returns boolean
language sql stable security definer set search_path = '' as $$
  with me as (select public.my_person() as pid),
  ppl as (
    select jsonb_array_elements(case when jsonb_typeof(value::jsonb) = 'array' then value::jsonb else '[]'::jsonb end) as p
    from public.kv where key = 'floorplan:people:v2'
  )
  select coalesce((select pid from me) is not null and (
    exists (select 1 from ppl, me where ppl.p->>'mgr' = me.pid)
    or exists (select 1 from ppl, me where ppl.p->>'id' = me.pid and ppl.p->>'payroll' = 'true')
  ), false)
$$;

-- Company books: only full floor access may read or write them.
create function public.kv_read_restricted(k text) returns boolean
language sql immutable set search_path = '' as $$
  select k in ('floorplan:fin:v1', 'floorplan:div:v1', 'floorplan:bank:v1')
$$;
-- Stores the app only lets supervisors and payroll change.
create function public.kv_write_restricted(k text) returns boolean
language sql immutable set search_path = '' as $$
  select k in ('floorplan:fin:v1', 'floorplan:div:v1', 'floorplan:bank:v1',
               'floorplan:people:v2', 'floorplan:pay:v1', 'floorplan:conduct:v1', 'floorplan:apps')
$$;

create policy "staff read stores" on public.kv for select to authenticated
  using ((select public.my_person()) is not null
         and (not public.kv_read_restricted(key) or (select public.is_full_access())));

-- The directory may be created by any staff member while it does not exist yet, so the
-- very first sign-in can seed it; after that only full floor access changes it.
create policy "staff create stores" on public.kv for insert to authenticated
  with check ((select public.my_person()) is not null
              and (not public.kv_write_restricted(key) or (select public.is_full_access())
                   or key = 'floorplan:people:v2'));

create policy "staff update stores" on public.kv for update to authenticated
  using ((select public.my_person()) is not null
         and (not public.kv_write_restricted(key) or (select public.is_full_access())))
  with check ((select public.my_person()) is not null);

create policy "own profile, or all with full access" on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_full_access()));

-- Write a store only if nobody else has written it since you last read it.
-- Returns ok = false with the current version and value when they have.
create function public.kv_put(p_key text, p_value text, p_version bigint)
returns table (ok boolean, version bigint, value text)
language plpgsql security invoker set search_path = '' as $$
declare v bigint;
begin
  if p_version = 0 then
    insert into public.kv (key, value, version, updated_by)
    values (p_key, p_value, 1, (select auth.uid()))
    on conflict (key) do nothing
    returning kv.version into v;
  else
    update public.kv set value = p_value, version = kv.version + 1,
                         updated_at = now(), updated_by = (select auth.uid())
    where kv.key = p_key and kv.version = p_version
    returning kv.version into v;
  end if;
  if v is not null then
    return query select true, v, null::text;
  else
    return query select false, kv.version, kv.value from public.kv where kv.key = p_key;
    if not found then
      raise exception 'not allowed to write %', p_key using errcode = '42501';
    end if;
  end if;
end;
$$;

revoke execute on function public.kv_put(text, text, bigint) from public, anon;
grant execute on function public.kv_put(text, text, bigint) to authenticated;
revoke execute on function public.my_person() from public, anon;
grant execute on function public.my_person() to authenticated;
revoke execute on function public.is_full_access() from public, anon;
grant execute on function public.is_full_access() to authenticated;

-- live updates to every signed-in client
alter publication supabase_realtime add table public.kv;
