-- Quasar · designed and built by Haze
-- Aliases come first (Haze, 2026-12-10): the name everyone sees is the alias, and the real name
-- (people.name) is for HR only. The app swaps them when it loads people; the one place the
-- database writes a name for others to read, chat notifications, does the same here.
create or replace function public.note_chat_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  who_name text := coalesce((select coalesce(nullif(trim(alias), ''), name) from public.people where id = new.author), 'Someone');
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


-- Haze (person hasan) works as Lex Levy.
update public.people set alias = 'Lex Levy' where id = 'hasan' and coalesce(alias, '') = '';
