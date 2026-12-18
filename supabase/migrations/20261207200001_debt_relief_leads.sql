-- Quasar · designed and built by Haze
-- Sales leads are people looking for debt relief: debt settlement (negotiating unsecured debt
-- down) and debt validation (asking a collector to prove a debt under the FDCPA, 15 U.S.C.
-- 1692g, and Regulation F, 12 CFR 1006.34). A lead keeps who they are and their situation;
-- each debt they carry is its own row, with where its validation and settlement stand.
-- Amounts are in US dollars. No Social Security numbers or full account numbers are kept.

alter table public.sales_records
  add column if not exists program           text not null default '' check (program in ('', 'settlement', 'validation', 'both')),
  add column if not exists dob               date,
  add column if not exists address           text not null default '',
  add column if not exists city              text not null default '',
  add column if not exists state             text not null default '',      -- two letters, e.g. TX
  add column if not exists zip               text not null default '',
  add column if not exists language          text not null default '',
  add column if not exists best_time         text not null default '',      -- when to call, in their time zone
  add column if not exists consent_calls     boolean not null default false, -- agreed to be called (TCPA)
  add column if not exists consent_sms       boolean not null default false, -- agreed to texts
  add column if not exists consent_at        timestamptz,
  add column if not exists employment        text not null default '',
  add column if not exists employer          text not null default '',
  add column if not exists monthly_income    numeric check (monthly_income is null or monthly_income >= 0),
  add column if not exists monthly_expenses  numeric check (monthly_expenses is null or monthly_expenses >= 0),
  add column if not exists housing           text not null default '',
  add column if not exists hardship          text not null default '',
  add column if not exists hardship_note     text not null default '',
  add column if not exists bankruptcy        text not null default '',      -- never, filed before, filing now, thinking about it
  add column if not exists prior_program     text not null default '',      -- another settlement or debt management plan
  add column if not exists campaign          text not null default '',
  add column if not exists qualification     text not null default '' check (qualification in ('', 'pending', 'qualified', 'not_qualified')),
  add column if not exists disqualified_reason text not null default '';

create table if not exists public.sales_debts (
  id                  uuid primary key default gen_random_uuid(),
  record_id           uuid not null references public.sales_records(id) on delete cascade,
  creditor            text not null default '',     -- who holds it now
  original_creditor   text not null default '',
  collector           text not null default '',     -- collection agency or law firm, if any
  account_type        text not null default '',
  account_last4       text not null default '' check (account_last4 ~ '^[0-9]{0,4}$'),
  balance             numeric not null default 0 check (balance >= 0),
  monthly_payment     numeric check (monthly_payment is null or monthly_payment >= 0),
  last_payment_on     date,
  opened_on           date,
  status              text not null default '',     -- current, late, charged off, in collections, lawsuit, judgment
  lawsuit             boolean not null default false,
  validation_status   text not null default 'not_sent' check (validation_status in ('not_sent', 'sent', 'received', 'validated', 'not_validated')),
  validation_sent_on  date,
  validation_reply_on date,
  settlement_status   text not null default 'open' check (settlement_status in ('open', 'negotiating', 'settled', 'paid', 'removed')),
  settled_amount      numeric check (settled_amount is null or settled_amount >= 0),
  settled_on          date,
  note                text not null default '',
  created_by          text references public.people(id) on delete set null,
  created_at          timestamptz not null default now()
);
create index if not exists sales_debts_record on public.sales_debts (record_id);
alter table public.sales_debts enable row level security;

-- whoever can see the lead sees its debts; its owner, whoever took it in, or whoever runs the floor changes them
create policy read on public.sales_debts for select to authenticated using ((select public.can_see_record(record_id)));
create policy write on public.sales_debts for all to authenticated
  using (exists (select 1 from public.sales_records r where r.id = record_id and (r.owner = (select public.my_person()) or r.created_by = (select public.my_person()) or (select public.is_full_access()))))
  with check (exists (select 1 from public.sales_records r where r.id = record_id and (r.owner = (select public.my_person()) or r.created_by = (select public.my_person()) or (select public.is_full_access()))));

notify pgrst, 'reload schema';
