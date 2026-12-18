-- Quasar · designed and built by Haze
-- A login given a password by someone else (made or reset in HR, or seeded) must pick its own
-- at the next sign-in. The API sets the flag; the person clears it, for themselves only.
alter table public.profiles add column if not exists must_change_password boolean not null default false;

create or replace function public.password_changed() returns void
language sql security definer set search_path = '' as $$
  update public.profiles set must_change_password = false where user_id = (select auth.uid())
$$;
revoke execute on function public.password_changed() from public, anon;
grant execute on function public.password_changed() to authenticated;
