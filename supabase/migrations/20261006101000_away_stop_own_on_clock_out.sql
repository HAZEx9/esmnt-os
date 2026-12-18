-- Quasar · designed and built by Haze
-- Clocking out banks anything still running. Training and meeting are set by a supervisor,
-- but the person themselves may stop their own running one (never start or extend it).
create policy stop_own on public.away for update to authenticated
  using (person_id = (select public.my_person()) and running_since is not null)
  with check (person_id = (select public.my_person()) and running_since is null);
