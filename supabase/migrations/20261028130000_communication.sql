-- Quasar · designed and built by Haze
-- Communication: the Global chat everyone is in (and no one can leave), team chats, group
-- chats anyone can start, direct chats, and requests to a department (management,
-- IT, HR, payroll, operations) with a reply thread. Announcements already exist and move
-- into the same menu group in the app.

-- ============================================================ chat
-- A channel is a key: 'global' for everyone, 'team:<lead id>' for a lead and the people who
-- report to them, 'group:<group id>' for a group someone made, 'dm:<id>:<id>' (the two ids
-- sorted) for two people.
create table public.chat_groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) between 1 and 80),
  members    text[] not null check (cardinality(members) >= 1),
  created_by text references public.people(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.chat_messages (
  id         uuid primary key default gen_random_uuid(),
  channel    text not null check (channel = 'global' or channel like 'team:%' or channel like 'group:%' or channel like 'dm:%:%'),
  author     text references public.people(id) on delete set null,
  body       text not null check (length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  edited_at  timestamptz,
  deleted    boolean not null default false
);
create index chat_messages_channel_at on public.chat_messages (channel, created_at desc);

-- how far each person has read in each channel, for the unread counts
create table public.chat_reads (
  person_id text not null references public.people(id) on delete cascade,
  channel   text not null,
  read_at   timestamptz not null default now(),
  primary key (person_id, channel)
);

-- may the caller read (and so write in) this channel?
create or replace function public.can_read_channel(ch text) returns boolean
language sql stable security definer set search_path = '' as $$
  with me as (select public.my_person() as pid)
  select case
    when (select pid from me) is null then false
    when ch = 'global' then true
    when ch like 'group:%' then exists (select 1 from public.chat_groups g
      where g.id::text = substr(ch, 7) and (select pid from me) = any(g.members))
    when ch like 'team:%' then
      substr(ch, 6) = (select pid from me)
      or substr(ch, 6) = (select manager_id from public.people where id = (select pid from me))
      or public.is_full_access()
    when ch like 'dm:%:%' then (select pid from me) = any(string_to_array(substr(ch, 4), ':'))
    else false
  end
$$;

alter table public.chat_groups enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_reads enable row level security;

create policy chat_read on public.chat_messages for select to authenticated using (public.can_read_channel(channel));
create policy chat_send on public.chat_messages for insert to authenticated
  with check (author = public.my_person() and public.can_read_channel(channel) and not deleted);
-- you edit or take back only your own; the row stays so a thread keeps its shape
create policy chat_edit on public.chat_messages for update to authenticated
  using (author = public.my_person()) with check (author = public.my_person());

-- a group: its members see it and may rename it or add people; whoever starts one is in it
create policy group_read on public.chat_groups for select to authenticated using (public.my_person() = any(members));
create policy group_start on public.chat_groups for insert to authenticated
  with check (created_by = public.my_person() and public.my_person() = any(members));
create policy group_change on public.chat_groups for update to authenticated
  using (public.my_person() = any(members)) with check (public.my_person() = any(members));

-- leaving a group is the one change that takes you out of it, so it goes through here
create or replace function public.leave_group(gid uuid) returns void
language sql security definer set search_path = '' as $$
  update public.chat_groups set members = array_remove(members, public.my_person())
  where id = gid and public.my_person() = any(members);
  delete from public.chat_groups where id = gid and cardinality(members) = 0;
$$;
grant execute on function public.leave_group(uuid) to authenticated;

create policy reads_own on public.chat_reads for all to authenticated
  using (person_id = public.my_person()) with check (person_id = public.my_person());

-- ============================================================ requests
create table public.requests (
  id         uuid primary key default gen_random_uuid(),
  created_by text not null references public.people(id) on delete cascade,
  dept       text not null check (dept in ('management', 'it', 'hr', 'payroll', 'operations')),
  subject    text not null check (length(trim(subject)) > 0),
  body       text not null default '',
  priority   text not null default 'normal' check (priority in ('normal', 'high')),
  status     text not null default 'open' check (status in ('open', 'working', 'done')),
  assignee   text references public.people(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index requests_dept_status on public.requests (dept, status);

create table public.request_replies (
  id         uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests(id) on delete cascade,
  author     text references public.people(id) on delete set null,
  body       text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now()
);
create index request_replies_request on public.request_replies (request_id, created_at);

-- who answers a department: supervisors and payroll answer everything; a login whose role is
-- that department (it, hr, payroll) answers its own
create or replace function public.handles_dept(d text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_full_access()
    or exists (select 1 from public.profiles p
               where p.user_id = (select auth.uid()) and p.status = 'active' and p.role_id = d)
$$;

create or replace function public.can_see_request(rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.requests r
                 where r.id = rid and (r.created_by = public.my_person() or public.handles_dept(r.dept)))
$$;

alter table public.requests enable row level security;
alter table public.request_replies enable row level security;

create policy req_read on public.requests for select to authenticated
  using (created_by = public.my_person() or public.handles_dept(dept));
create policy req_raise on public.requests for insert to authenticated
  with check (created_by = public.my_person() and status = 'open' and assignee is null);
-- whoever answers the department moves it along; the person who raised it may close or reopen their own
create policy req_move on public.requests for update to authenticated
  using (public.handles_dept(dept) or created_by = public.my_person())
  with check (public.handles_dept(dept) or created_by = public.my_person());
create policy req_withdraw on public.requests for delete to authenticated
  using (created_by = public.my_person() and status = 'open');

create policy reply_read on public.request_replies for select to authenticated using (public.can_see_request(request_id));
create policy reply_write on public.request_replies for insert to authenticated
  with check (author = public.my_person() and public.can_see_request(request_id));

create function public.touch_request() returns trigger
language plpgsql set search_path = '' as $$ begin new.updated_at := now(); return new; end; $$;
create trigger requests_touch before update on public.requests
  for each row execute function public.touch_request();

alter publication supabase_realtime add table public.chat_groups, public.chat_messages, public.chat_reads, public.requests, public.request_replies;

-- everyone gets the chat and requests; Announcements was already on every role
update public.roles set pages = pages || array['/comms/global', '/comms/chat', '/comms/requests']
  where not pages @> array['/comms/chat'];
