-- Quasar · designed and built by Haze
-- Owners hold every permission, as in the app's isOwner(). Full floor access is now:
-- you are an owner, somebody reports to you, or you hold the payroll right.
create or replace function public.is_full_access() returns boolean
language sql stable security definer set search_path = '' as $$
  with me as (select public.my_person() as pid),
  ppl as (
    select jsonb_array_elements(case when jsonb_typeof(value::jsonb) = 'array' then value::jsonb else '[]'::jsonb end) as p
    from public.kv where key = 'floorplan:people:v2'
  )
  select coalesce((select pid from me) is not null and (
    exists (select 1 from ppl, me where ppl.p->>'mgr' = me.pid)
    or exists (select 1 from ppl, me where ppl.p->>'id' = me.pid
                 and (ppl.p->>'payroll' = 'true' or ppl.p->>'owner' = 'true'))
  ), false)
$$;

-- Hamzeh and Hasan are equals: both at the top of the chart, both owners. The sales agents
-- report to Hamzeh, as the app's own starting directory has it.
update public.kv set value =
  '[{"id":"hamzeh","name":"Hamzeh","title":"CEO","mgr":"","owner":true},'
  '{"id":"hasan","name":"Hasan","title":"COO","mgr":"","owner":true,"email":"hnrd79.2@gmail.com"},'
  '{"id":"sales-agent-1","name":"Sales agent 1","title":"Sales agent","mgr":"hamzeh"},'
  '{"id":"sales-agent-2","name":"Sales agent 2","title":"Sales agent","mgr":"hamzeh"},'
  '{"id":"sales-agent-3","name":"Sales agent 3","title":"Sales agent","mgr":"hamzeh"},'
  '{"id":"sales-agent-4","name":"Sales agent 4","title":"Sales agent","mgr":"hamzeh"},'
  '{"id":"sales-agent-5","name":"Sales agent 5","title":"Sales agent","mgr":"hamzeh"}]',
  version = version + 1, updated_at = now()
where key = 'floorplan:people:v2';
