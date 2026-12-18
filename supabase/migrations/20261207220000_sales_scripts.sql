-- Quasar · designed and built by Haze
-- Sales › Scripts & rebuttals, and the Tree: the call script as a branching tree that agents
-- follow live during a call (opener, qualification, objections, close), plus written scripts,
-- methods and rebuttals. Everyone on staff reads them; owners and whoever runs the floor or
-- supervises a team (managers) change them. The starter content ships in the app and is
-- saved here the first time a manager adopts it, so nothing is seeded in SQL.

create table if not exists public.sales_tree_nodes (
  id          uuid primary key default gen_random_uuid(),
  parent_id   uuid references public.sales_tree_nodes(id) on delete cascade,  -- null: the root of a call tree
  kind        text not null default 'step' check (kind in ('step', 'objection', 'close', 'end')),
  label       text not null default '',     -- the branch as the agent picks it: what the caller said or chose
  title       text not null default '',     -- the step's own name, shown at the top of the panel
  say         text not null default '',     -- what the agent says
  tip         text not null default '',     -- for the agent only: what to listen for, compliance notes
  goto_id     uuid references public.sales_tree_nodes(id) on delete set null,    -- jump back into the flow
  sort        int  not null default 0,
  updated_by  text references public.people(id) on delete set null,
  updated_at  timestamptz not null default now()
);
create index if not exists sales_tree_nodes_parent on public.sales_tree_nodes (parent_id, sort);

create table if not exists public.sales_playbook (
  id          uuid primary key default gen_random_uuid(),
  section     text not null check (section in ('script', 'rebuttal', 'method')),
  title       text not null check (length(trim(title)) > 0),
  body        text not null default '',
  tags        text not null default '',     -- words to search by, e.g. "credit score, fees"
  sort        int  not null default 0,
  updated_by  text references public.people(id) on delete set null,
  updated_at  timestamptz not null default now()
);
create index if not exists sales_playbook_section on public.sales_playbook (section, sort);

alter table public.sales_tree_nodes enable row level security;
alter table public.sales_playbook enable row level security;

create policy read on public.sales_tree_nodes for select to authenticated using ((select public.me_staff()));
create policy write on public.sales_tree_nodes for all to authenticated
  using ((select public.is_full_access()) or (select public.me_supervisor()))
  with check ((select public.is_full_access()) or (select public.me_supervisor()));
create policy read on public.sales_playbook for select to authenticated using ((select public.me_staff()));
create policy write on public.sales_playbook for all to authenticated
  using ((select public.is_full_access()) or (select public.me_supervisor()))
  with check ((select public.is_full_access()) or (select public.me_supervisor()));

grant select, insert, update, delete on public.sales_tree_nodes, public.sales_playbook to authenticated;

-- roles that open the pipeline open the scripts page too
update public.roles set pages = array_append(pages, '/sales/scripts')
  where '/sales/pipeline' = any(pages) and not ('/sales/scripts' = any(pages));

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.sales_tree_nodes, public.sales_playbook;
  end if;
end $$;

notify pgrst, 'reload schema';
