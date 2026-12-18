-- ESMNT OS · built on Quasar by Haze
-- Product teams and a sales pipeline for every product.
--
-- Who:
--   * staff are put on a product's team with a role (lead, sales, support, dev or member). Being
--     on a team lets someone see that product, its users, flags, tickets and releases, and work
--     its sales pipeline, even without the See products power. Billing still needs Handle billing.
--   * Run products (product_admin) puts people on teams; anyone can see their own team rows.
--   * every product gets its own pipeline (sales_pipelines.product_id), made for it when the
--     product is added. The ESMNT pipeline (product_id null, id 'esmnt') is for the company's own
--     deals: partnerships, agency work, anything not tied to one product.

-- ---------------------------------------------------------------- teams
create table public.product_team (
  product_id text not null references public.products(id) on delete cascade,
  person_id  text not null references public.people(id) on delete cascade,
  role       text not null default 'member' check (role in ('lead', 'sales', 'support', 'dev', 'member')),
  added_by   text references public.people(id) on delete set null,
  added_at   timestamptz not null default now(),
  primary key (product_id, person_id)
);
create index on public.product_team (person_id);

create function public.on_product_team(pid text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.product_team t where t.product_id = pid and t.person_id = public.my_person())
$$;
create function public.can_see_product(pid text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.me_products() or public.on_product_team(pid)
$$;
revoke execute on function public.on_product_team(text), public.can_see_product(text) from public, anon;
grant execute on function public.on_product_team(text), public.can_see_product(text) to authenticated;

alter table public.product_team enable row level security;
create policy read on public.product_team for select to authenticated
  using ((select public.me_products()) or person_id = (select public.my_person()));
create policy write on public.product_team for all to authenticated
  using ((select public.me_product_admin())) with check ((select public.me_product_admin()));
grant select, insert, update, delete on public.product_team to authenticated;
alter publication supabase_realtime add table public.product_team;

-- a team member sees their product and its working lists
drop policy read on public.products;
create policy read on public.products for select to authenticated using ((select public.can_see_product(id)));
drop policy read on public.product_users;
create policy read on public.product_users for select to authenticated using ((select public.can_see_product(product_id)));
drop policy read on public.feature_flags;
create policy read on public.feature_flags for select to authenticated using ((select public.can_see_product(product_id)));
drop policy read on public.support_tickets;
create policy read on public.support_tickets for select to authenticated using ((select public.can_see_product(product_id)));
drop policy read on public.releases;
create policy read on public.releases for select to authenticated using ((select public.can_see_product(product_id)));
drop policy read on public.support_replies;
create policy read on public.support_replies for select to authenticated using (
  exists (select 1 from public.support_tickets t where t.id = ticket_id and (select public.can_see_product(t.product_id))));

-- ---------------------------------------------------------------- a pipeline per product
alter table public.sales_pipelines add column product_id text references public.products(id) on delete set null;
create unique index sales_pipelines_one_per_product on public.sales_pipelines (product_id) where product_id is not null;

-- the product's team works its pipeline, on top of the pipeline's own visibility
create or replace function public.can_see_pipeline(pid text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.me_staff() and (
    public.is_full_access()
    or exists (select 1 from public.sales_pipelines p
               where p.id = pid and (p.visibility = 'everyone' or public.my_person() = any(p.viewers)
                                     or (p.product_id is not null and public.on_product_team(p.product_id))))
  )
$$;

-- B2B SaaS stages, each with its statuses; used for every new pipeline made here
create function public.make_sales_pipeline(pid text, pname text, pcolor text, product text, psort int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  shape jsonb := '[
    ["Lead",          "#8B8F99", null,   ["New", "Researching", "Attempted"]],
    ["Contacted",     "#6AA2FF", null,   ["Talking", "Call back", "Waiting on them"]],
    ["Demo",          "#B197FC", null,   ["Demo booked", "Demo done"]],
    ["Trial",         "#E3AA45", null,   ["Trial started", "Trial ending soon"]],
    ["Proposal",      "#F2C14E", null,   ["Proposal sent", "Negotiating"]],
    ["Won",           "#4CC38A", "won",  ["Signed", "Onboarded"]],
    ["Lost",          "#F07167", "lost", ["No budget", "Went with someone else", "No reply"]]
  ]';
  st jsonb; sid uuid; i int := 0;
begin
  -- a product's pipeline is its team's (and whoever runs the floor); the company one is everyone's
  insert into public.sales_pipelines (id, name, color, sort, product_id, visibility)
    values (pid, pname, pcolor, psort, product, case when product is null then 'everyone' else 'chosen' end)
    on conflict (id) do nothing;
  if not found then return; end if;
  for st in select * from jsonb_array_elements(shape) loop
    i := i + 1;
    insert into public.sales_stages (pipeline_id, name, color, sort, outcome)
      values (pid, st->>0, st->>1, i, st->>2) returning id into sid;
    insert into public.sales_statuses (stage_id, name, sort)
      select sid, s, row_number() over () from jsonb_array_elements_text(st->3) s;
  end loop;
end $$;
revoke execute on function public.make_sales_pipeline(text, text, text, text, int) from public, anon, authenticated;

create function public.product_pipeline() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.make_sales_pipeline(new.id, new.name, new.colour, new.id, 100 + new.sort);
  return new;
end $$;
create trigger products_pipeline after insert on public.products
  for each row execute function public.product_pipeline();

-- the company's own pipeline, then one for each product there already is
select public.make_sales_pipeline('esmnt', 'ESMNT', '#7357F6', null, 50);
select public.make_sales_pipeline(p.id, p.name, p.colour, p.id, 100 + p.sort) from public.products p;
