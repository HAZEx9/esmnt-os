-- Quasar · designed and built by Haze
-- The wheel pays cash, so the server decides: it checks a spin is left (one per five OB or
-- Fish closes, over the whole record), draws the prize and records it. Nobody can write a
-- win directly any more.
drop policy own on public.spins;

create function public.spin() returns text
language plpgsql security definer set search_path = '' as $$
declare
  me text := public.my_person();
  earned int; used int; prize text;
  prizes text[] := array['5 JOD', 'Extra 15 min break', '10 JOD', '25 JOD', '15 JOD', 'Lunch on the house', '20 JOD', '50 JOD'];
begin
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('quasar-spin:' || me));   -- one spin at a time
  select count(*) / 5 into earned from public.deals where person_id = me and type in ('OB', 'Fish');
  select count(*) into used from public.spins where person_id = me;
  if earned - used <= 0 then raise exception 'No spins left'; end if;
  prize := prizes[1 + floor(random() * array_length(prizes, 1))::int];
  insert into public.spins (person_id, prize) values (me, prize);
  return prize;
end;
$$;
revoke execute on function public.spin() from public, anon;
grant execute on function public.spin() to authenticated;
