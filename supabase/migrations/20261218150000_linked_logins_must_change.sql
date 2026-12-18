-- ESMNT OS · built on Quasar by Haze
-- A login joined to a person through pending_links was made by someone else (Authentication >
-- Add user), so its password is not the person's own: flag it so they pick a new one at sign-in.
create or replace function public.link_pending_login() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pid text; rid text;
begin
  select person_id, role_id into pid, rid from public.pending_links where email = lower(new.email);
  if pid is not null then
    insert into public.profiles (user_id, person_id, email, role_id, must_change_password)
    values (new.id, pid, lower(new.email), rid, true)
    on conflict do nothing;
    delete from public.pending_links where email = lower(new.email);
  end if;
  return new;
end;
$$;
revoke execute on function public.link_pending_login() from public, anon, authenticated;
