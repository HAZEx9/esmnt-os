-- Quasar · live updates on Cloud SQL (in place of Supabase realtime).
-- After any change to a table the app watches live (the ones the migrations add to the
-- supabase_realtime publication), tell the API which table it was: pg_notify on the
-- 'quasar_live' channel, with the table's name and nothing else. The API passes the name to
-- open browsers, which refetch through PostgREST, so row-level security still applies.
-- Statement-level, so a bulk change sends one notice. Notices go out when the change commits.
-- Safe to run again: it adds the trigger only where it is missing. The API runs this file at
-- start-up, so a table added to the publication later goes live on the next API deploy.

create or replace function public.notify_live() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_notify('quasar_live', tg_table_name);
  return null;
end $$;
revoke execute on function public.notify_live() from public, anon, authenticated;

do $$
declare t record;
begin
  for t in select schemaname, tablename from pg_publication_tables
           where pubname = 'supabase_realtime' and schemaname = 'public' loop
    continue when exists (select 1 from pg_trigger
      where tgname = 'live_notify' and tgrelid = format('%I.%I', t.schemaname, t.tablename)::regclass);
    execute format('create trigger live_notify after insert or update or delete or truncate on %I.%I
                    for each statement execute function public.notify_live()', t.schemaname, t.tablename);
  end loop;
end $$;
