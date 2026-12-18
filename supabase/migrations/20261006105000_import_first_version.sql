-- Quasar · designed and built by Haze
-- Bring in a first-version backup.
--
-- The browser reads the backup file and sends its stores as they were saved: one key per
-- store ("floorplan:time:v1" and so on), each holding the JSON string the first version
-- wrote. Everything is converted here, in one transaction, so a bad file changes nothing.
--
-- It only ever adds. A record that is already here is left exactly as it is, and each old
-- id maps to the same new id every time, so importing the same file twice adds nothing the
-- second time. Desks are already seeded, so for those the backup only fills in what is
-- still blank: who sits there, the note, and any kit not yet checked or tagged.
--
-- Owners only. Device settings (theme, hidden groups) and the shift rules are not taken
-- from a backup; those are set in Admin.

create or replace function public.v1_uuid(old_id text) returns uuid
language sql immutable set search_path = '' as $$
  select md5('quasar-v1:' || old_id)::uuid
$$;

create or replace function public.v1_at(v jsonb) returns timestamptz
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'number' and (v #>> '{}')::numeric > 0
              then to_timestamp((v #>> '{}')::numeric / 1000) end
$$;

create or replace function public.import_v1(stores jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  st      jsonb := '{}';
  k       text;
  n       int;
  counts  jsonb := '{}';
  ppl     jsonb; tim jsonb; dls jsonb; spn jsonb; pay jsonb; cdt jsonb; lnd jsonb;
  ann     jsonb; tks jsonb; ntf jsonb; fin jsonb; dvs jsonb; bnk jsonb; dsk jsonb;
  newp    text[];
  views   jsonb := '{"tclock":"/ops/today","tocc":"/ops/occupancy","mission":"/ops/plus","mccomm":"/ops/commission",
    "wheel":"/ops/wheel","annview":"/ops/announcements","directory":"/hr/directory","conduct":"/hr/conduct","lnd":"/hr/learning",
    "tsheet":"/hr/timesheet","tleave":"/hr/leave","floor":"/it/floor-plan","tickets":"/it/tickets","paymine":"/books/owed",
    "payexp":"/books/pnl","payout":"/books/money-out","payroll":"/books/payroll","payapp":"/books/approvals","paydocs":"/books/docs"}';
begin
  if not public.is_owner(public.my_person()) then
    raise exception 'Only an owner can bring in a first-version backup';
  end if;

  -- each store arrives as the string the first version saved; a store that will not parse is skipped
  for k in select jsonb_object_keys(stores) loop
    begin
      st := st || jsonb_build_object(k, (stores ->> k)::jsonb);
    exception when others then null;
    end;
  end loop;
  ppl := st -> 'floorplan:people:v2';  tim := st -> 'floorplan:time:v1';   dls := st -> 'floorplan:deals:v1';
  spn := st -> 'floorplan:spins:v1';   pay := st -> 'floorplan:pay:v1';    cdt := st -> 'floorplan:conduct:v1';
  lnd := st -> 'floorplan:lnd:v1';     ann := st -> 'floorplan:ann:v1';    tks := st -> 'floorplan:tickets:v1';
  ntf := st -> 'floorplan:notif:v1';   fin := st -> 'floorplan:fin:v1';    dvs := st -> 'floorplan:div:v1';
  bnk := st -> 'floorplan:bank:v1';    dsk := st -> 'floorplan:desks:v3';

  -- ---------------------------------------------------------------- people
  if jsonb_typeof(ppl) = 'array' then
    with ins as (
      insert into public.people (id, name, alias, title, shift_id, badge, email, phone, dob, start_date, note, payroll, owner)
      select p->>'id', p->>'name', nullif(p->>'alias', ''), nullif(p->>'title', ''),
             case when p->>'shift' in (select id from public.shifts) then p->>'shift' else (select id from public.shifts order by sort limit 1) end,
             nullif(p->>'badge', ''), nullif(p->>'email', ''), nullif(p->>'phone', ''),
             case when p->>'dob' ~ '^\d{4}-\d{2}-\d{2}$' then (p->>'dob')::date end,
             case when p->>'start' ~ '^\d{4}-\d{2}-\d{2}$' then (p->>'start')::date end,
             nullif(p->>'note', ''),
             case p->>'payroll' when 'true' then true when 'false' then false end,
             coalesce((p->>'owner')::boolean, false)
      from jsonb_array_elements(ppl) p
      where coalesce(p->>'id', '') <> '' and length(trim(coalesce(p->>'name', ''))) > 0
      on conflict (id) do nothing
      returning id
    ) select array_agg(id) into newp from ins;
    -- managers, for the people just added only
    update public.people t set manager_id = p->>'mgr'
    from jsonb_array_elements(ppl) p
    where t.id = p->>'id' and t.id = any(coalesce(newp, '{}'))
      and nullif(p->>'mgr', '') in (select id from public.people) and p->>'mgr' <> t.id;
    counts := counts || jsonb_build_object('people', coalesce(array_length(newp, 1), 0));
  end if;

  -- ---------------------------------------------------------------- time
  if jsonb_typeof(tim) = 'object' then
    insert into public.clock_days (person_id, day, clock_in, clock_out, manual_break)
    select pid, d::date,
           case when e->>'in'  ~ '^\d{1,2}:\d{2}' then (e->>'in')::time end,
           case when e->>'out' ~ '^\d{1,2}:\d{2}' then (e->>'out')::time end,
           greatest(0, coalesce(case when jsonb_typeof(e->'brk') = 'number' then (e->>'brk')::numeric::int end, 75))
    from jsonb_each(case when jsonb_typeof(tim->'clock') = 'object' then tim->'clock' else '{}' end) c(pid, days),
         jsonb_each(case when jsonb_typeof(days) = 'object' then days else '{}' end) x(d, e)
    where pid in (select id from public.people) and d ~ '^\d{4}-\d{2}-\d{2}$'
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('clock_days', n);

    -- breaks: the newer {used, s} records, or the older single stretch {s, e}
    insert into public.breaks (person_id, day, kind, used_min)
    select pid, d::date, b.kind,
           greatest(0, coalesce(
             case when jsonb_typeof(b.rec->'used') = 'number' then (b.rec->>'used')::numeric::int end,
             case when b.rec->>'s' ~ '^\d{1,2}:\d{2}' and b.rec->>'e' ~ '^\d{1,2}:\d{2}' then
               ((extract(epoch from ((b.rec->>'e')::time - (b.rec->>'s')::time)) / 60)::int + 1440) % 1440 end,
             0))
    from jsonb_each(case when jsonb_typeof(tim->'clock') = 'object' then tim->'clock' else '{}' end) c(pid, days),
         jsonb_each(case when jsonb_typeof(days) = 'object' then days else '{}' end) x(d, e),
         jsonb_each(case when jsonb_typeof(e->'breaks') = 'object' then e->'breaks' else '{}' end) b(kind, rec)
    where b.kind in ('rr', 'b1', 'b2', 'lunch') and jsonb_typeof(b.rec) = 'object'
      and exists (select 1 from public.clock_days cd where cd.person_id = pid and cd.day::text = d)
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('breaks', n);

    insert into public.away (person_id, day, kind, used_min)
    select pid, d::date, e->'away'->>'kind', greatest(0, coalesce((e->'away'->>'used')::numeric::int, 0))
    from jsonb_each(case when jsonb_typeof(tim->'clock') = 'object' then tim->'clock' else '{}' end) c(pid, days),
         jsonb_each(case when jsonb_typeof(days) = 'object' then days else '{}' end) x(d, e)
    where jsonb_typeof(e->'away') = 'object' and e->'away'->>'kind' in ('training', 'meeting')
      and exists (select 1 from public.clock_days cd where cd.person_id = pid and cd.day::text = d)
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('away', n);

    insert into public.leave_requests (id, person_id, type, from_date, to_date, days, note, status, created_by, decided_by, created_at, decided_at)
    select public.v1_uuid(l->>'id'), l->>'pid', l->>'type', (l->>'from')::date, (l->>'to')::date,
           greatest(0, coalesce((l->>'days')::numeric, 0)), coalesce(l->>'note', ''),
           coalesce(nullif(l->>'status', ''), 'pending'),
           case when coalesce(l->>'status', 'pending') = 'pending' then l->>'pid' end,
           case when coalesce(l->>'status', 'pending') <> 'pending' and l->>'by' in (select id from public.people) then l->>'by' end,
           coalesce(public.v1_at(l->'at'), now()),
           case when coalesce(l->>'status', 'pending') <> 'pending' then coalesce(public.v1_at(l->'decidedAt'), public.v1_at(l->'at')) end
    from jsonb_array_elements(case when jsonb_typeof(tim->'leave') = 'array' then tim->'leave' else '[]' end) l
    where l->>'pid' in (select id from public.people)
      and l->>'type' in ('annual','sick','maternity','paternity','pilgrimage','education','study','childcare','unpaid')
      and coalesce(l->>'status', 'pending') in ('pending', 'approved', 'rejected')
      and l->>'from' ~ '^\d{4}-\d{2}-\d{2}$' and l->>'to' ~ '^\d{4}-\d{2}-\d{2}$' and l->>'to' >= l->>'from'
      and coalesce(l->>'id', '') <> ''
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('leave', n);

    insert into public.saturdays (person_id, day)
    select pid, (d #>> '{}')::date
    from jsonb_each(case when jsonb_typeof(tim->'sats') = 'object' then tim->'sats' else '{}' end) s(pid, ds),
         jsonb_array_elements(case when jsonb_typeof(ds) = 'array' then ds else '[]' end) d
    where pid in (select id from public.people) and d #>> '{}' ~ '^\d{4}-\d{2}-\d{2}$'
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('saturdays', n);
  end if;

  -- ---------------------------------------------------------------- deals: one row per deal id
  if jsonb_typeof(dls) = 'array' then
    insert into public.deals (id, person_id, day, nth, deal_ref, client, title, type, fished_from, note, tags, gif, created_at)
    select public.v1_uuid(x->>'id' || ':' || r.ref), x->>'pid', (x->>'date')::date,
           greatest(1, least(10, coalesce((x->>'nth')::numeric::int, 1) + r.i::int - 1)),
           r.ref, coalesce(nullif(x->>'client', ''), '-'), coalesce(x->>'title', ''),
           case when x->>'type' = 'Fish' and x->>'fished' in (select id from public.people) and x->>'fished' <> x->>'pid' then 'Fish'
                when x->>'type' in ('IB', 'OB', 'Referral', 'OCC') then x->>'type' else 'IB' end,
           case when x->>'type' = 'Fish' and x->>'fished' in (select id from public.people) and x->>'fished' <> x->>'pid' then x->>'fished' end,
           coalesce(x->>'note', ''),
           coalesce((select array_agg(t #>> '{}') from jsonb_array_elements(case when jsonb_typeof(x->'tags') = 'array' then x->'tags' else '[]' end) t), '{}'),
           coalesce(x->>'gif', ''), coalesce(public.v1_at(x->'at'), now())
    from jsonb_array_elements(dls) x,
         jsonb_array_elements_text(case when jsonb_typeof(x->'ids') = 'array' then x->'ids' else jsonb_build_array(x->>'id') end) with ordinality r(ref, i)
    where x->>'pid' in (select id from public.people) and x->>'date' ~ '^\d{4}-\d{2}-\d{2}$' and coalesce(r.ref, '') <> ''
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('deals', n);
  end if;

  if jsonb_typeof(spn) = 'array' then
    insert into public.spins (id, person_id, prize, created_at)
    select public.v1_uuid(x->>'id'), x->>'pid', x->>'prize', coalesce(public.v1_at(x->'at'), now())
    from jsonb_array_elements(spn) x
    where x->>'pid' in (select id from public.people) and coalesce(x->>'prize', '') <> '' and coalesce(x->>'id', '') <> ''
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('spins', n);
  end if;

  -- ---------------------------------------------------------------- pay
  if jsonb_typeof(pay) = 'object' then
    insert into public.base_pay (person_id, monthly_jod)
    select pid, greatest(0, v::numeric)
    from jsonb_each_text(case when jsonb_typeof(pay->'base') = 'object' then pay->'base' else '{}' end) b(pid, v)
    where pid in (select id from public.people) and v ~ '^\d+(\.\d+)?$'
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('base_pay', n);

    insert into public.commission_filings (id, person_id, period, deals, rate_usd, amount_usd, label, status, filed_by, decided_by, created_at, decided_at)
    select public.v1_uuid(c->>'id'), c->>'pid', c->>'period', greatest(0, coalesce((c->>'deals')::numeric::int, 0)),
           coalesce((c->>'rate')::numeric, 0), coalesce((c->>'amount')::numeric, 0), coalesce(c->>'label', ''),
           c->>'status',
           case when c->>'by' in (select id from public.people) then c->>'by' end,
           case when c->>'appBy' in (select id from public.people) then c->>'appBy' end,
           coalesce(public.v1_at(c->'at'), now()), public.v1_at(c->'decidedAt')
    from jsonb_array_elements(case when jsonb_typeof(pay->'comm') = 'array' then pay->'comm' else '[]' end) c
    where c->>'pid' in (select id from public.people) and c->>'period' ~ '^\d{4}-\d{2}$'
      and c->>'status' in ('pending', 'approved', 'rejected') and coalesce(c->>'id', '') <> ''
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('commission_filings', n);
  end if;

  -- ---------------------------------------------------------------- conduct
  if jsonb_typeof(cdt) = 'object' then
    insert into public.warnings (id, person_id, day, kind, reason, issued_by)
    select public.v1_uuid(w->>'id'), w->>'pid', (w->>'date')::date, w->>'kind', coalesce(w->>'reason', ''),
           case when w->>'by' in (select id from public.people) then w->>'by' end
    from jsonb_array_elements(case when jsonb_typeof(cdt->'warnings') = 'array' then cdt->'warnings' else '[]' end) w
    where w->>'pid' in (select id from public.people) and w->>'kind' in ('verbal', 'written')
      and w->>'date' ~ '^\d{4}-\d{2}-\d{2}$' and coalesce(w->>'id', '') <> ''
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('warnings', n);

    insert into public.suspensions (id, person_id, from_date, to_date, reason, imposed_by, created_at)
    select public.v1_uuid(s->>'id'), s->>'pid', (s->>'from')::date, (s->>'to')::date, coalesce(s->>'reason', ''),
           case when s->>'by' in (select id from public.people) then s->>'by' end, coalesce(public.v1_at(s->'at'), now())
    from jsonb_array_elements(case when jsonb_typeof(cdt->'suspensions') = 'array' then cdt->'suspensions' else '[]' end) s
    where s->>'pid' in (select id from public.people)
      and s->>'from' ~ '^\d{4}-\d{2}-\d{2}$' and s->>'to' ~ '^\d{4}-\d{2}-\d{2}$' and s->>'to' >= s->>'from'
      and coalesce(s->>'id', '') <> ''
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('suspensions', n);
  end if;

  -- ---------------------------------------------------------------- L&D
  if jsonb_typeof(lnd) = 'object' then
    insert into public.courses (id, name, detail, body, minutes, kind, mandatory, quiz, created_by, created_at)
    select c->>'id', c->>'name', coalesce(c->>'detail', ''), coalesce(c->>'body', ''),
           greatest(5, coalesce((c->>'mins')::numeric::int, 60)),
           case when c->>'kind' in ('core', 'product', 'compliance', 'skills') then c->>'kind' else 'core' end,
           coalesce((c->>'mandatory')::boolean, false), nullif(c->>'quiz', ''),
           case when c->>'by' in (select id from public.people) then c->>'by' end,
           coalesce(public.v1_at(c->'at'), now())
    from jsonb_array_elements(case when jsonb_typeof(lnd->'courses') = 'array' then lnd->'courses' else '[]' end) c
    where coalesce(c->>'id', '') <> '' and coalesce(c->>'name', '') <> ''
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('courses', n);

    insert into public.course_assignments (id, person_id, course_id, due, status, assigned_by, created_at, done_at)
    select public.v1_uuid(a->>'id'), a->>'pid', a->>'courseId',
           case when a->>'due' ~ '^\d{4}-\d{2}-\d{2}$' then (a->>'due')::date end,
           case when a->>'status' in ('assigned', 'started', 'done') then a->>'status' else 'assigned' end,
           case when a->>'by' in (select id from public.people) then a->>'by' end,
           coalesce(public.v1_at(a->'at'), now()), public.v1_at(a->'doneAt')
    from jsonb_array_elements(case when jsonb_typeof(lnd->'assigned') = 'array' then lnd->'assigned' else '[]' end) a
    where a->>'pid' in (select id from public.people) and a->>'courseId' in (select id from public.courses)
      and coalesce(a->>'id', '') <> ''
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('course_assignments', n);

    insert into public.course_progress (person_id, course_id, cleared, accuracy, boss, boss_accuracy)
    select split_part(q.key, '|', 1), split_part(q.key, '|', 2),
           case when jsonb_typeof(q.value->'cleared') = 'object' then q.value->'cleared' else '{}' end,
           case when jsonb_typeof(q.value->'acc') = 'object' then q.value->'acc' else '{}' end,
           coalesce((q.value->>'boss')::boolean, false),
           case when jsonb_typeof(q.value->'bossAcc') = 'number' then (q.value->>'bossAcc')::numeric::int end
    from jsonb_each(case when jsonb_typeof(lnd->'quiz') = 'object' then lnd->'quiz' else '{}' end) q
    where split_part(q.key, '|', 1) in (select id from public.people)
      and split_part(q.key, '|', 2) in (select id from public.courses)
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('course_progress', n);
  end if;

  -- ---------------------------------------------------------------- announcements
  if jsonb_typeof(ann) = 'array' then
    insert into public.announcements (id, title, body, tag, pinned, holiday_from, holiday_to, posted_by, created_at)
    select public.v1_uuid(a->>'id'), a->>'title', coalesce(a->>'body', ''),
           case when hol then 'holiday' when a->>'tag' in ('info', 'policy', 'event', 'urgent') then a->>'tag' else 'info' end,
           coalesce((a->>'pin')::boolean, false) or hol,
           case when hol then (a->'hol'->>'from')::date end,
           case when hol then greatest((a->'hol'->>'from')::date, coalesce(nullif(a->'hol'->>'to', '')::date, (a->'hol'->>'from')::date)) end,
           (select id from public.people p where lower(p.name) = lower(trim(coalesce(a->>'by', ''))) limit 1),
           coalesce(public.v1_at(a->'at'), now())
    from jsonb_array_elements(ann) a,
         lateral (select jsonb_typeof(a->'hol') = 'object' and coalesce(a->'hol'->>'from', '') ~ '^\d{4}-\d{2}-\d{2}$'
                    and coalesce(nullif(a->'hol'->>'to', ''), a->'hol'->>'from') ~ '^\d{4}-\d{2}-\d{2}$' as hol) h
    where coalesce(a->>'title', '') <> '' and coalesce(a->>'id', '') <> ''
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('announcements', n);
  end if;

  -- ---------------------------------------------------------------- tickets and notifications
  if jsonb_typeof(tks) = 'array' then
    insert into public.tickets (id, created_by, desk_id, subject, body, priority, status, created_at, updated_at)
    select public.v1_uuid(t->>'id'), t->>'by',
           case when t->>'deskId' in (select id from public.desks) then t->>'deskId' end,
           t->>'subject', coalesce(t->>'body', ''),
           case when t->>'pri' = 'high' then 'high' else 'normal' end,
           case when t->>'status' in ('open', 'working', 'done') then t->>'status' else 'open' end,
           coalesce(public.v1_at(t->'at'), now()), coalesce(public.v1_at(t->'at'), now())
    from jsonb_array_elements(tks) t
    where t->>'by' in (select id from public.people) and coalesce(t->>'subject', '') <> '' and coalesce(t->>'id', '') <> ''
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('tickets', n);
  end if;

  if jsonb_typeof(ntf) = 'array' then
    insert into public.notifications (id, recipient, kind, title, body, goto, read, created_at)
    select public.v1_uuid(x->>'id'), x->>'to', coalesce(nullif(x->>'kind', ''), 'note'), x->>'title', coalesce(x->>'body', ''),
           coalesce(views ->> (x->>'goto'), ''), coalesce((x->>'read')::boolean, false), coalesce(public.v1_at(x->'at'), now())
    from jsonb_array_elements(ntf) x
    where x->>'to' in (select id from public.people) and coalesce(x->>'title', '') <> '' and coalesce(x->>'id', '') <> ''
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('notifications', n);
  end if;

  -- ---------------------------------------------------------------- the company books
  if jsonb_typeof(fin) = 'array' then
    insert into public.fin_lines (id, day, kind, category, vendor, note, amount_jod, created_by, created_at)
    select public.v1_uuid(f->>'id'), (f->>'date')::date, f->>'kind', coalesce(nullif(f->>'cat', ''), 'Other'),
           coalesce(f->>'vendor', ''), coalesce(f->>'note', ''), (f->>'amount')::numeric,
           case when f->>'by' in (select id from public.people) then f->>'by' end, coalesce(public.v1_at(f->'at'), now())
    from jsonb_array_elements(fin) f
    where f->>'kind' in ('income', 'expense') and f->>'date' ~ '^\d{4}-\d{2}-\d{2}$'
      and jsonb_typeof(f->'amount') = 'number' and (f->>'amount')::numeric > 0 and coalesce(f->>'id', '') <> ''
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('fin_lines', n);
  end if;

  if jsonb_typeof(dvs) = 'object' then
    insert into public.dividends (period, declared_jod)
    select per, v::numeric from jsonb_each_text(dvs) d(per, v)
    where per ~ '^\d{4}-\d{2}$' and v ~ '^\d+(\.\d+)?$'
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('dividends', n);
  end if;

  if jsonb_typeof(bnk) = 'array' then
    insert into public.bank_withdrawals (id, day, amount_jod, note, created_by, created_at)
    select public.v1_uuid(b->>'id'), (b->>'date')::date, (b->>'amount')::numeric, coalesce(b->>'note', ''),
           case when b->>'by' in (select id from public.people) then b->>'by' end, coalesce(public.v1_at(b->'at'), now())
    from jsonb_array_elements(bnk) b
    where b->>'date' ~ '^\d{4}-\d{2}-\d{2}$' and jsonb_typeof(b->'amount') = 'number' and (b->>'amount')::numeric > 0
      and coalesce(b->>'id', '') <> ''
    on conflict do nothing;
    get diagnostics n = row_count; counts := counts || jsonb_build_object('bank_withdrawals', n);
  end if;

  -- ---------------------------------------------------------------- desks: fill in only what is blank
  if jsonb_typeof(dsk) = 'array' then
    update public.desks t set
      agent_id = coalesce(t.agent_id, (select id from public.people p where p.name = d->>'agent' limit 1)),
      note = case when t.note = '' then coalesce(d->>'note', '') else t.note end
    from jsonb_array_elements(dsk) d
    where t.id = d->>'id' and ((t.agent_id is null and coalesce(d->>'agent', '') <> '') or (t.note = '' and coalesce(d->>'note', '') <> ''));
    get diagnostics n = row_count; counts := counts || jsonb_build_object('desks', n);

    update public.desk_items t set
      status = case when t.status = 'new' then i.value->>'status' else t.status end,
      serial = case when t.serial = '' then coalesce(i.value->>'serial', '') else t.serial end
    from jsonb_array_elements(dsk) d, jsonb_each(case when jsonb_typeof(d->'items') = 'object' then d->'items' else '{}' end) i
    where t.desk_id = d->>'id' and t.item = i.key and i.value->>'status' in ('new', 'ok', 'miss', 'bad')
      and ((t.status = 'new' and i.value->>'status' <> 'new') or (t.serial = '' and coalesce(i.value->>'serial', '') <> ''));
    get diagnostics n = row_count; counts := counts || jsonb_build_object('desk_items', n);
  end if;

  return counts;
end
$$;

revoke all on function public.import_v1(jsonb) from public, anon;
grant execute on function public.import_v1(jsonb) to authenticated;
