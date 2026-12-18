-- ESMNT OS · built on Quasar by Haze
-- Products: the SaaS back office. Every ESMNT product, the customers (tenants) who use them,
-- plans and subscriptions, each product's end users, feature flags, one support inbox, releases
-- and incidents, and an audit log of every change.
--
-- Three new powers:
--   products       see the Products group (portfolio, customers, tickets, releases, audit)
--   product_admin  change product users, flags, releases and tickets
--   billing        see and change plans, subscriptions and revenue (owner-only to give or take)
-- Owners have all three. The registry lives here; live product data (users, usage) arrives through
-- the product-admin edge function, which acts with each product's own admin key held as a secret.

-- ---------------------------------------------------------------- powers
alter table public.roles drop constraint if exists roles_powers_check;
alter table public.profiles drop constraint if exists profiles_extra_powers_check;
alter table public.profiles drop constraint if exists profiles_removed_powers_check;
alter table public.roles
  add constraint roles_powers_check check (powers <@ array['full', 'supervise', 'payroll', 'users', 'announce', 'books', 'products', 'product_admin', 'billing']);
alter table public.profiles
  add constraint profiles_extra_powers_check check (extra_powers <@ array['full', 'supervise', 'payroll', 'users', 'announce', 'books', 'products', 'product_admin', 'billing']),
  add constraint profiles_removed_powers_check check (removed_powers <@ array['full', 'supervise', 'payroll', 'users', 'announce', 'books', 'products', 'product_admin', 'billing']);

create or replace function public.has_power(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.is_owner(public.my_person()) or p = any(coalesce(public.my_powers(), '{}')), false)
$$;
create or replace function public.me_products() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_power('products') or public.has_power('product_admin') or public.has_power('billing')
$$;
create or replace function public.me_product_admin() returns boolean
language sql stable security definer set search_path = '' as $$ select public.has_power('product_admin') $$;
create or replace function public.me_billing() returns boolean
language sql stable security definer set search_path = '' as $$ select public.has_power('billing') $$;
revoke execute on function public.has_power(text), public.me_products(), public.me_product_admin(), public.me_billing() from public, anon;
grant execute on function public.has_power(text), public.me_products(), public.me_product_admin(), public.me_billing() to authenticated;

-- billing is money: only an owner gives or takes it, like books
create or replace function public.guard_announce_power() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  big constant text[] := array['full', 'users', 'books', 'announce', 'billing'];
  before_has text[] := '{}'; after_has text[] := '{}';
  old_role text[]; new_role text[];
begin
  if (select auth.uid()) is null or public.is_owner(public.my_person()) then return new; end if;
  if tg_table_name = 'roles' then
    if tg_op = 'UPDATE' then before_has := array(select unnest(old.powers) intersect select unnest(big)); end if;
    after_has := array(select unnest(new.powers) intersect select unnest(big));
  else
    if tg_op = 'UPDATE' then
      before_has := array(select 'x:' || unnest(old.extra_powers) intersect select 'x:' || unnest(big))
                 || array(select 'r:' || unnest(old.removed_powers) intersect select 'r:' || unnest(big));
      old_role := (select powers from public.roles where id = old.role_id);
    end if;
    after_has := array(select 'x:' || unnest(new.extra_powers) intersect select 'x:' || unnest(big))
              || array(select 'r:' || unnest(new.removed_powers) intersect select 'r:' || unnest(big));
    new_role := (select powers from public.roles where id = new.role_id);
    if new.role_id is distinct from (case when tg_op = 'UPDATE' then old.role_id end)
       and (coalesce(new_role, '{}') && array['full', 'users', 'books', 'billing'] or coalesce(old_role, '{}') && array['full', 'users', 'books', 'billing']) then
      raise exception 'Only an owner can give or take a role that runs the floor, manages users, keeps the books or handles billing.'
        using errcode = '42501';
    end if;
  end if;
  if (select array_agg(x order by x) from unnest(before_has) x) is distinct from (select array_agg(x order by x) from unnest(after_has) x) then
    raise exception 'Only an owner can give or take the powers to run the floor, manage users, keep the books, handle billing or post announcements.'
      using errcode = '42501';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- tables
create table public.products (
  id          text primary key check (id ~ '^[a-z0-9-]+$'),
  name        text not null,
  tagline     text not null default '',
  category    text not null default '',
  status      text not null default 'building' check (status in ('live', 'beta', 'building', 'paused', 'sunset')),
  url         text not null default '',
  admin_url   text not null default '',
  colour      text not null default '#9D7BFF',
  version     text not null default '',
  stack       text not null default 'other' check (stack in ('supabase', 'gcp', 'hostinger', 'other')),
  connector   text not null default 'none' check (connector in ('none', 'supabase', 'api')),
  owner_id    text references public.people(id) on delete set null,
  launched_on date,
  domain_expires date,
  ssl_expires date,
  notes       text not null default '',
  sort        int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.customers (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(name) between 1 and 200),
  domain        text not null default '',
  country       text not null default '',
  contact_name  text not null default '',
  contact_email text not null default '',
  owner_id      text references public.people(id) on delete set null,
  health        text not null default 'good' check (health in ('good', 'watch', 'risk')),
  notes         text not null default '',
  created_at    timestamptz not null default now()
);

create table public.plans (
  id         text primary key,
  product_id text not null references public.products(id) on delete cascade,
  name       text not null,
  price_usd  numeric(10, 2) not null default 0 check (price_usd >= 0),
  billing    text not null default 'month' check (billing in ('month', 'year', 'once', 'custom')),
  seats      int,
  features   text[] not null default '{}',
  active     boolean not null default true,
  sort       int not null default 0
);

create table public.subscriptions (
  id           uuid primary key default gen_random_uuid(),
  customer_id  uuid not null references public.customers(id) on delete cascade,
  product_id   text not null references public.products(id) on delete cascade,
  plan_id      text references public.plans(id) on delete set null,
  status       text not null default 'active' check (status in ('trial', 'active', 'past_due', 'paused', 'cancelled')),
  seats        int not null default 1 check (seats >= 0),
  mrr_usd      numeric(12, 2) not null default 0 check (mrr_usd >= 0),
  started_on   date not null default current_date,
  renews_on    date,
  trial_ends   date,
  cancelled_on date,
  external_ref text not null default '',
  created_at   timestamptz not null default now()
);
create index subscriptions_customer on public.subscriptions (customer_id);
create index subscriptions_product on public.subscriptions (product_id);

-- end users of a product: kept in step from the product by the connector, or entered by hand
create table public.product_users (
  id           uuid primary key default gen_random_uuid(),
  product_id   text not null references public.products(id) on delete cascade,
  customer_id  uuid references public.customers(id) on delete set null,
  external_id  text not null default '',
  name         text not null default '',
  email        text not null default '',
  role         text not null default 'member',
  status       text not null default 'active' check (status in ('active', 'invited', 'suspended')),
  last_seen_at timestamptz,
  created_at   timestamptz not null default now(),
  unique (product_id, email)
);

create table public.feature_flags (
  id           uuid primary key default gen_random_uuid(),
  product_id   text not null references public.products(id) on delete cascade,
  key          text not null check (key ~ '^[a-z0-9_.-]+$'),
  description  text not null default '',
  rollout      text not null default 'off' check (rollout in ('off', 'all', 'plans', 'customers')),
  plan_ids     text[] not null default '{}',
  customer_ids uuid[] not null default '{}',
  updated_by   text references public.people(id) on delete set null,
  updated_at   timestamptz not null default now(),
  unique (product_id, key)
);

create sequence public.support_ref_seq start 1001;
create table public.support_tickets (
  id              uuid primary key default gen_random_uuid(),
  ref             int not null unique default nextval('public.support_ref_seq'),
  product_id      text not null references public.products(id) on delete cascade,
  customer_id     uuid references public.customers(id) on delete set null,
  requester_email text not null default '',
  subject         text not null check (length(subject) between 1 and 200),
  body            text not null default '',
  priority        text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  status          text not null default 'open' check (status in ('open', 'pending', 'solved', 'closed')),
  assignee        text references public.people(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create table public.support_replies (
  id         uuid primary key default gen_random_uuid(),
  ticket_id  uuid not null references public.support_tickets(id) on delete cascade,
  author_id  text references public.people(id) on delete set null,
  body       text not null check (length(body) between 1 and 10000),
  internal   boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.releases (
  id          uuid primary key default gen_random_uuid(),
  product_id  text not null references public.products(id) on delete cascade,
  kind        text not null default 'release' check (kind in ('release', 'incident', 'maintenance')),
  version     text not null default '',
  title       text not null,
  notes       text not null default '',
  status      text not null default 'done' check (status in ('planned', 'investigating', 'monitoring', 'done')),
  severity    text check (severity in ('minor', 'major', 'critical')),
  happened_on date not null default current_date,
  created_by  text references public.people(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table public.product_audit (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  actor_id    text references public.people(id) on delete set null,
  product_id  text references public.products(id) on delete set null,
  action      text not null,
  target      text not null default '',
  detail      jsonb not null default '{}'
);
create index product_audit_at on public.product_audit (at desc);

-- ---------------------------------------------------------------- audit: every change is written down
create or replace function public.audit_product_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb := to_jsonb(coalesce(new, old));
  pid text := case when tg_table_name = 'products' then r->>'id' else r->>'product_id' end;
  label text := coalesce(r->>'name', r->>'key', r->>'subject', r->>'title', r->>'email', r->>'id', '');
begin
  insert into public.product_audit (actor_id, product_id, action, target, detail)
  values (public.my_person(), pid, tg_table_name || '.' || lower(tg_op), label,
          case when tg_op = 'UPDATE' then jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new)) else r end);
  return coalesce(new, old);
end $$;

do $$ declare t text; begin
  foreach t in array array['products', 'plans', 'subscriptions', 'product_users', 'feature_flags', 'support_tickets', 'releases'] loop
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function public.audit_product_change()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- row-level security
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.product_users enable row level security;
alter table public.feature_flags enable row level security;
alter table public.support_tickets enable row level security;
alter table public.support_replies enable row level security;
alter table public.releases enable row level security;
alter table public.product_audit enable row level security;

-- read: anyone with any product power
create policy read on public.products        for select to authenticated using ((select public.me_products()));
create policy read on public.customers       for select to authenticated using ((select public.me_products()));
create policy read on public.product_users   for select to authenticated using ((select public.me_products()));
create policy read on public.feature_flags   for select to authenticated using ((select public.me_products()));
create policy read on public.support_tickets for select to authenticated using ((select public.me_products()));
create policy read on public.support_replies for select to authenticated using ((select public.me_products()));
create policy read on public.releases        for select to authenticated using ((select public.me_products()));
create policy read on public.product_audit   for select to authenticated using ((select public.me_product_admin()) or (select public.me_billing()));
-- plans and subscriptions are money: billing only
create policy read on public.plans         for select to authenticated using ((select public.me_billing()));
create policy read on public.subscriptions for select to authenticated using ((select public.me_billing()));

-- write: product admins run products, users, flags, releases and support; billing runs customers, plans and subscriptions
create policy write on public.products        for all to authenticated using ((select public.me_product_admin())) with check ((select public.me_product_admin()));
create policy write on public.product_users   for all to authenticated using ((select public.me_product_admin())) with check ((select public.me_product_admin()));
create policy write on public.feature_flags   for all to authenticated using ((select public.me_product_admin())) with check ((select public.me_product_admin()));
create policy write on public.releases        for all to authenticated using ((select public.me_product_admin())) with check ((select public.me_product_admin()));
create policy write on public.support_tickets for all to authenticated using ((select public.me_product_admin())) with check ((select public.me_product_admin()));
create policy write on public.support_replies for insert to authenticated
  with check ((select public.me_products()) and author_id = (select public.my_person()));
create policy write on public.customers     for all to authenticated
  using ((select public.me_billing()) or (select public.me_product_admin())) with check ((select public.me_billing()) or (select public.me_product_admin()));
create policy write on public.plans         for all to authenticated using ((select public.me_billing())) with check ((select public.me_billing()));
create policy write on public.subscriptions for all to authenticated using ((select public.me_billing())) with check ((select public.me_billing()));
-- the audit log is written only by the trigger and the edge function; nobody edits it

grant select, insert, update, delete on public.products, public.customers, public.plans, public.subscriptions,
  public.product_users, public.feature_flags, public.support_tickets, public.releases to authenticated;
grant select, insert on public.support_replies to authenticated;
grant select on public.product_audit to authenticated;
grant usage on sequence public.support_ref_seq to authenticated;

alter publication supabase_realtime add table public.products, public.customers, public.plans, public.subscriptions,
  public.product_users, public.feature_flags, public.support_tickets, public.support_replies, public.releases, public.product_audit;

-- ---------------------------------------------------------------- the portfolio
insert into public.products (id, name, tagline, category, status, url, colour, stack, connector, sort) values
  ('mokhtar',    'Mokhtar',         'Conversation intelligence for the Arabic market',      'Call intelligence',     'live',     'https://mokhtar.io',     '#7A6AF0', 'supabase', 'supabase', 1),
  ('brft',       'BRFT',            'Outsourced sales teams and a sales CRM',               'Outsourced sales',      'live',     'https://getbrft.com',    '#00D26A', 'other',    'none',     2),
  ('wrenchover', 'Wrenchover',      'A marketplace for small business sales in the trades', 'Business marketplace',  'beta',     'https://wrenchover.com', '#00968E', 'other',    'none',     3),
  ('kaido',      'Kaidō',           'Agent infrastructure and multi-agent orchestration',   'Agent orchestration',   'building', '',                       '#805CF0', 'other',    'none',     4),
  ('aleph',      'Aleph Suite',     'Operations and ERP for multi-branch organisations',   'Operations and ERP',            'beta',     '',                       '#FF8C28', 'other',    'none',     5),
  ('arben',      'Arben Analytics', 'Live dashboards and reporting on your own data',       'Analytics',             'beta',     '',                       '#EB2878', 'other',    'none',     6),
  ('quro',       'Quro',            'A clinic and patient platform built for compliance',                         'Healthcare',            'beta',     '',                       '#2896DC', 'other',    'none',     7),
  ('bayn',       'Bayn AI',         'AI agents that speak Arabic and English',              'Voice and text AI',                    'building', '',                       '#6E5AFF', 'other',    'none',     8)
on conflict (id) do nothing;

-- owners get the product powers on their role
update public.roles set powers = powers || array['products', 'product_admin', 'billing']
 where id = 'owner' and not ('products' = any(powers));
