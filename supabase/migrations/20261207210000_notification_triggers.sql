-- Quasar · designed and built by Haze
-- Notifications the database raises itself, for things that do not start on a Quasar screen
-- (the website's forms) or that should not depend on every screen remembering to send one
-- (chat). They land in public.notifications like any other, so the bell, its pop-up and the
-- unread count in the tab title pick them up with no change on screen.
--   chat         a direct message or a group message → everyone else in it. While the last one
--                is still unread, later messages in the same chat update it rather than piling up.
--   website      a message from the website's contact form → whoever runs the floor
--   applicant    an application from the website's careers form → whoever runs the floor
-- "Whoever runs the floor" is the same rule as is_full_access(): a supervisor, or someone who
-- holds the payroll right; people who have left are skipped.

create or replace function public.floor_runners() returns setof text
language sql stable security definer set search_path = '' as $$
  select p.id from public.people p
  where coalesce(p.status, 'active') = 'active' and (public.is_supervisor(p.id) or public.can_file_pay(p.id))
$$;
revoke execute on function public.floor_runners() from public, anon, authenticated;

-- one note to one person; for chat, folded into the unread note for the same chat if there is one
create or replace function public.raise_note(who text, k text, t text, b text, g text, fold boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if who is null then return; end if;
  if fold then
    update public.notifications set title = t, body = b, created_at = now()
     where recipient = who and kind = k and goto = g and not read;
    if found then return; end if;
  end if;
  insert into public.notifications (recipient, kind, title, body, goto) values (who, k, t, coalesce(b, ''), coalesce(g, ''));
end $$;
revoke execute on function public.raise_note(text, text, text, text, text, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------- chat
create or replace function public.note_chat_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  who_name text := coalesce((select name from public.people where id = new.author), 'Someone');
  snippet  text := left(regexp_replace(new.body, '\s+', ' ', 'g'), 120);
  g        text := '/comms/chat?c=' || new.channel;
  parts    text[];
  grp      record;
  r        text;
begin
  if new.deleted then return new; end if;
  if new.channel like 'dm:%:%' then
    parts := string_to_array(substr(new.channel, 4), ':');
    foreach r in array parts loop
      if r is distinct from new.author then
        perform public.raise_note(r, 'chat', 'Message from ' || who_name, snippet, g, true);
      end if;
    end loop;
  elsif new.channel like 'group:%' then
    select name, members into grp from public.chat_groups where id::text = substr(new.channel, 7);
    if found then
      foreach r in array grp.members loop
        if r is distinct from new.author then
          perform public.raise_note(r, 'chat', grp.name || ': ' || who_name, snippet, g, true);
        end if;
      end loop;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists note_chat_message on public.chat_messages;
create trigger note_chat_message after insert on public.chat_messages
  for each row execute function public.note_chat_message();

-- ---------------------------------------------------------------- website forms
-- Only where the website intake is installed (migration 20261207120000_website_intake).
do $outer$
begin
  if to_regclass('public.website_messages') is not null then
    execute $f$
      create or replace function public.note_website_message() returns trigger
      language plpgsql security definer set search_path = '' as $$
      declare r text;
      begin
        if new.status <> 'new' then return new; end if;
        for r in select public.floor_runners() loop
          perform public.raise_note(r, 'website', 'Website message from ' || coalesce(nullif(trim(new.name), ''), 'a visitor'),
            left(regexp_replace(coalesce(nullif(trim(new.message), ''), new.email, ''), '\s+', ' ', 'g'), 120), '/sales/website');
        end loop;
        return new;
      end $$;
    $f$;
    execute 'drop trigger if exists note_website_message on public.website_messages';
    execute 'create trigger note_website_message after insert on public.website_messages for each row execute function public.note_website_message()';
  end if;

  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'applications' and column_name = 'reference') then
    execute $f$
      create or replace function public.note_web_application() returns trigger
      language plpgsql security definer set search_path = '' as $$
      declare r text;
      begin
        if new.reference is null then return new; end if;          -- added on a Quasar screen, not from the site
        for r in select public.floor_runners() loop
          perform public.raise_note(r, 'applicant', 'New application: ' || new.name,
            coalesce(nullif(new.position, ''), 'From the website') || ' - from the website', '/hr/recruitment/' || new.id);
        end loop;
        return new;
      end $$;
    $f$;
    execute 'drop trigger if exists note_web_application on public.applications';
    execute 'create trigger note_web_application after insert on public.applications for each row execute function public.note_web_application()';
  end if;
end
$outer$;
