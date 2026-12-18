-- Quasar · designed and built by Haze
-- A login made in the dashboard for an email listed here is linked to that person the
-- moment it is created, so the first sign-in works without a manual step.
create table public.pending_links (
  email      text primary key,
  person_id  text not null,
  created_at timestamptz not null default now()
);
alter table public.pending_links enable row level security;   -- no policies: server only

create function public.link_pending_login() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pid text;
begin
  select person_id into pid from public.pending_links where email = lower(new.email);
  if pid is not null then
    insert into public.profiles (user_id, person_id, email)
    values (new.id, pid, lower(new.email))
    on conflict do nothing;
    delete from public.pending_links where email = lower(new.email);
  end if;
  return new;
end;
$$;
revoke execute on function public.link_pending_login() from public, anon, authenticated;

create trigger link_pending_login after insert on auth.users
  for each row execute function public.link_pending_login();

-- ESMNT OS: the Legacy directory and logins that were seeded here are gone. A fresh ESMNT OS
-- database starts empty; the first owner is added with supabase/esmnt/first_owner.sql.
