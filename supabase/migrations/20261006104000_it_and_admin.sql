-- Quasar · designed and built by Haze
-- IT and Admin.
-- The equipment inventory belongs to whoever runs the floor. A rep may read the kit at
-- their own desk, never the rest of the floor's (they still see who sits where).
drop policy read on public.desk_items;
create policy read on public.desk_items for select to authenticated using (
  (select public.is_full_access())
  or exists (select 1 from public.desks d where d.id = desk_id and d.agent_id = (select public.my_person()))
);

-- Shift times and the company rules change for everyone at once.
alter publication supabase_realtime add table public.settings, public.shifts;
