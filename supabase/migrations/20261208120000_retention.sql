-- Quasar · keep consumer data only as long as it is needed (FTC Safeguards Rule, 16 CFR 314.4(c)(6):
-- dispose of customer information no later than two years after it was last used).
-- A lead untouched for two years (no change to the record, no activity, no follow-up due) is
-- deleted with its debts, activity and follow-ups. Website contact messages go after two years.
-- public.run_retention() is called once a day by the Cloud Run job quasar-retention
-- (06:30 Amman, after the backup); every run is written to meta.retention_log.

create schema if not exists meta;
create table if not exists meta.retention_log (
  ran_at          timestamptz not null default now(),
  leads_deleted   int not null,
  messages_deleted int not null
);

create or replace function public.run_retention() returns meta.retention_log
language plpgsql security definer set search_path = '' as $$
declare
  cutoff timestamptz := now() - interval '2 years';
  leads int; msgs int;
  row meta.retention_log;
begin
  with gone as (
    delete from public.sales_records r
     where r.updated_at < cutoff and r.created_at < cutoff
       and not exists (select 1 from public.sales_activity a where a.record_id = r.id and a.at >= cutoff)
       and not exists (select 1 from public.sales_followups f where f.record_id = r.id and (f.created_at >= cutoff or f.due_at >= cutoff))
    returning 1)
  select count(*) into leads from gone;

  with gone as (delete from public.website_messages where created_at < cutoff returning 1)
  select count(*) into msgs from gone;

  insert into meta.retention_log (leads_deleted, messages_deleted) values (leads, msgs) returning * into row;
  return row;
end $$;
-- only the job (as the database owner) runs it; nobody signed in can
revoke execute on function public.run_retention() from public, anon, authenticated;
