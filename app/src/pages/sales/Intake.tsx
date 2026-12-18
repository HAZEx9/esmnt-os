// Quasar · designed and built by Haze
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useMe } from '../../lib/auth'
import { useAllRecords, useFields, usePipelines, useSales, useStages, useStatuses, type Field, type SalesRecord } from '../../data/pipeline'
import { money } from '../../domain/money'
import {
  ACCOUNT_TYPES, BANKRUPTCY, BEST_TIMES, DEBT_STATUSES, EMPLOYMENT, HARDSHIPS, HOUSING, LANGUAGES, PROGRAMS, US_STATES, type Debt, type Program,
} from '../../domain/debt'
import { toast } from '../../components/Toast'
import { PageSkeleton } from '../../components/Skeleton'
import '../../styles/directory.css'
import '../../styles/recruit.css'
import '../../styles/sales.css'

type Lead = { name: string; company: string; phone: string; email: string; source: string; value: string }
const BLANK: Lead = { name: '', company: '', phone: '', email: '', source: '', value: '' }
const COLS: (keyof Lead)[] = ['name', 'company', 'phone', 'email', 'source', 'value']
const SOURCES = ['Website form', 'Referral', 'Cold call', 'Walk-in', 'Social media', 'Event']

/* what Intake asks a debt relief lead beyond name and contact: where they live, their situation,
   consent, and each debt they carry (domain/debt.ts holds the lists) */
type Extra = {
  program: string; dob: string; address: string; city: string; state: string; zip: string; language: string; best_time: string
  employment: string; employer: string; monthly_income: string; monthly_expenses: string; housing: string
  hardship: string; hardship_note: string; bankruptcy: string; prior_program: string
  campaign: string; heard_via: string; consent_calls: boolean; consent_sms: boolean
}
const EXTRA: Extra = {
  program: '', dob: '', address: '', city: '', state: '', zip: '', language: '', best_time: '', employment: '', employer: '', monthly_income: '',
  monthly_expenses: '', housing: '', hardship: '', hardship_note: '', bankruptcy: '', prior_program: '', campaign: '', heard_via: '', consent_calls: false, consent_sms: false,
}
type DebtRow = { creditor: string; account_type: string; balance: string; monthly_payment: string; status: string; last_payment_on: string; collector: string; lawsuit: boolean }
const DEBT: DebtRow = { creditor: '', account_type: 'Credit card', balance: '', monthly_payment: '', status: '', last_payment_on: '', collector: '', lawsuit: false }
const usdNum = (s: string) => (s.trim() === '' ? null : Math.max(0, Number(s.replace(/[^\d.]/g, '')) || 0))
function extraFields(x: Extra): Partial<SalesRecord> {
  return {
    program: x.program as Program, dob: x.dob || null, address: x.address.trim(), city: x.city.trim(), state: x.state, zip: x.zip.trim(), language: x.language,
    best_time: x.best_time, employment: x.employment, employer: x.employer.trim(), monthly_income: usdNum(x.monthly_income), monthly_expenses: usdNum(x.monthly_expenses),
    housing: x.housing, hardship: x.hardship, hardship_note: x.hardship_note.trim(), bankruptcy: x.bankruptcy, prior_program: x.prior_program.trim(),
    campaign: x.campaign.trim(), heard_via: x.heard_via.trim(), consent_calls: x.consent_calls, consent_sms: x.consent_sms,
    consent_at: x.consent_calls || x.consent_sms ? new Date().toISOString() : null, qualification: 'pending',
  }
}
const debtRow = (d: DebtRow): Partial<Debt> => ({
  creditor: d.creditor.trim(), account_type: d.account_type, balance: usdNum(d.balance) ?? 0, monthly_payment: usdNum(d.monthly_payment),
  status: d.status, last_payment_on: d.last_payment_on || null, collector: d.collector.trim(), lawsuit: d.lawsuit,
})

const digits = (s: string) => s.replace(/\D+/g, '').slice(-9)          /* the last nine digits: +962 7… and 07… match */
const mail = (s: string) => s.trim().toLowerCase()

/* Sales › Intake. New leads into a pipeline, fast: one at a time with a form that stays put
   for the next, or many at once pasted from a sheet. Either way it warns about a phone or
   email already in the system, and hands the leads to an owner - you, a chosen person, or
   round the team in turn. */
export function Intake() {
  const me = useMe()
  const nav = useNavigate()
  const pipelines = usePipelines(), stagesQ = useStages(), statusesQ = useStatuses(), fieldsQ = useFields(), all = useAllRecords()
  const sales = useSales()
  const [pid, setPid] = useState<string | null>(null)
  const [stageId, setStageId] = useState<string | null>(null)
  const [mode, setMode] = useState<'one' | 'many'>('one')
  const [ownerMode, setOwnerMode] = useState<'me' | 'person' | 'turns' | 'none'>('me')
  const [ownerPick, setOwnerPick] = useState('')
  const [turnIds, setTurnIds] = useState<string[]>([])
  const turn = useRef(0)
  const [added, setAdded] = useState<SalesRecord[]>([])

  const live = (pipelines.data ?? []).filter(p => p.active)
  const p = live.find(x => x.id === pid) ?? live[0]
  const stages = useMemo(() => (stagesQ.data ?? []).filter(s => s.pipeline_id === p?.id && s.active), [stagesQ.data, p?.id])
  const stage = stages.find(s => s.id === stageId) ?? stages[0]
  const fields = (fieldsQ.data ?? []).filter(f => f.active && (!f.pipeline_id || f.pipeline_id === p?.id))
  const myId = me.person?.id ?? null

  if (!pipelines.data || !stagesQ.data || !statusesQ.data || !fieldsQ.data || !all.data) return <PageSkeleton />
  if (!p || !stage) return <div className="page"><div className="clempty">Create a pipeline in Sales settings first.</div></div>

  /** who gets the next lead */
  const nextOwner = () => {
    if (ownerMode === 'me') return myId
    if (ownerMode === 'person') return ownerPick || null
    if (ownerMode === 'turns' && turnIds.length) return turnIds[turn.current++ % turnIds.length]
    return null
  }
  /** a record already holding this phone or email, if any */
  const dupe = (l: Pick<Lead, 'phone' | 'email'>) => all.data!.find(r =>
    (l.phone && digits(l.phone).length >= 7 && digits(r.phone) === digits(l.phone)) || (l.email && mail(r.email) === mail(l.email)))
  const firstStatus = statusesQ.data.filter(s => s.stage_id === stage.id && s.active)[0]?.id ?? null

  async function add(l: Lead, custom: SalesRecord['custom'] = {}, note = '', extra: Partial<SalesRecord> = {}, debts: Partial<Debt>[] = []) {
    const owner = nextOwner()
    const row = { pipeline_id: p!.id, stage_id: stage!.id, status_id: firstStatus, name: l.name.trim(), company: l.company.trim(), phone: l.phone.trim(),
      email: l.email.trim(), source: l.source.trim(), value: Math.max(0, Number(l.value.replace(/[^\d.]/g, '')) || 0), owner, custom }
    const id = await sales.addRecord({ ...row, ...extra })
    for (const d of debts) await sales.addDebt(id, d)
    if (note.trim()) await sales.note(id, 'note', note.trim())
    const now = new Date().toISOString()
    setAdded(a => [{ ...row, id, archived: false, created_by: myId, created_at: now, updated_at: now }, ...a])
    return id
  }

  const who = (id: string | null) => (id ? me.everyone.find(x => x.id === id)?.name ?? 'Someone' : 'Nobody')
  const openRecord = (r: SalesRecord) => nav(`/sales/pipeline?p=${r.pipeline_id}&open=${r.id}`)

  return (
    <div className="page wide intake">
      <header className="page-head">
        <div><h1>Intake</h1><p>Take in people looking for debt settlement or debt validation: who they are, their situation and every debt, in one go.</p></div>
      </header>

      <section className="card intakeset" aria-label="Where they go">
        <label className="field"><span>Pipeline</span>
          <select value={p.id} onChange={e => { setPid(e.target.value); setStageId(null) }}>{live.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label className="field"><span>Starting stage</span>
          <select value={stage.id} onChange={e => setStageId(e.target.value)}>{stages.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="field"><span>Owner</span>
          <select value={ownerMode} onChange={e => setOwnerMode(e.target.value as typeof ownerMode)}>
            <option value="me">Me</option><option value="person">Someone else</option><option value="turns">Round the team, in turn</option><option value="none">Nobody yet</option>
          </select></label>
        {ownerMode === 'person' && (
          <label className="field"><span>Who</span>
            <select value={ownerPick} onChange={e => setOwnerPick(e.target.value)}><option value="">Choose…</option>{me.people.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        )}
        {ownerMode === 'turns' && (
          <div className="turns">
            <span className="muted">Shared between {turnIds.length || 'nobody yet'}{turnIds.length ? ` ${turnIds.length === 1 ? 'person' : 'people'}` : ''}:</span>
            <div className="turnpick">
              {me.people.map(x => (
                <button key={x.id} type="button" className={`satbtn${turnIds.includes(x.id) ? ' on' : ''}`} aria-pressed={turnIds.includes(x.id)}
                  onClick={() => setTurnIds(t => (t.includes(x.id) ? t.filter(y => y !== x.id) : [...t, x.id]))}>{x.name}</button>
              ))}
            </div>
          </div>
        )}
      </section>

      <div className="segtabs" role="tablist" aria-label="How">
        <button role="tab" aria-selected={mode === 'one'} className={mode === 'one' ? 'on' : ''} onClick={() => setMode('one')}>One lead</button>
        <button role="tab" aria-selected={mode === 'many'} className={mode === 'many' ? 'on' : ''} onClick={() => setMode('many')}>Paste many</button>
      </div>

      <div className="intakegrid">
        {mode === 'one'
          ? <OneLead fields={fields} dupe={dupe} onAdd={add} onOpen={openRecord} blocked={ownerMode === 'turns' && !turnIds.length} />
          : <ManyLeads dupe={dupe} onAdd={add} blocked={ownerMode === 'turns' && !turnIds.length} />}

        <aside className="card intakelog" aria-label="Added just now">
          <h2>Added just now <span className="segn">{added.length}</span></h2>
          {added.length ? (
            <ul className="fulist">
              {added.slice(0, 30).map(r => (
                <li key={r.id} className="fuitem">
                  <button className="fumain" onClick={() => openRecord(r)}>
                    <b>{r.name}</b><small>{r.company ? `${r.company} · ` : ''}{money(Number(r.value))} · {who(r.owner)}</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="bempty">Leads you add here appear in this list, and in {p.name} under {stage.name}.</p>}
        </aside>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ one at a time */
function OneLead({ fields, dupe, onAdd, onOpen, blocked }: {
  fields: Field[]; dupe: (l: Lead) => SalesRecord | undefined; blocked: boolean
  onAdd: (l: Lead, custom: SalesRecord['custom'], note: string, extra: Partial<SalesRecord>, debts: Partial<Debt>[]) => Promise<string>; onOpen: (r: SalesRecord) => void
}) {
  const [l, setL] = useState<Lead>(BLANK)
  const [custom, setCustom] = useState<Record<string, string>>({})
  const [note, setNote] = useState('')
  const [x, setX] = useState<Extra>(EXTRA)
  const [debts, setDebts] = useState<DebtRow[]>([{ ...DEBT }])
  const setx = (k: keyof Extra) => (e: { target: { value: string } }) => setX(v => ({ ...v, [k]: e.target.value }))
  const setDebt = (i: number, k: keyof DebtRow, v: string | boolean) => setDebts(ds => ds.map((d, j) => (j === i ? { ...d, [k]: v } : d)))
  const total = debts.reduce((n, d) => n + (usdNum(d.balance) ?? 0), 0)
  const [busy, setBusy] = useState(false)
  const first = useRef<HTMLInputElement>(null)
  const set = (k: keyof Lead) => (e: { target: { value: string } }) => setL(x => ({ ...x, [k]: e.target.value }))
  const same = dupe(l)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!l.name.trim() || blocked) return
    setBusy(true)
    try {
      const c: SalesRecord['custom'] = {}
      for (const f of fields) { const v = custom[f.id]?.trim(); if (v) c[f.id] = f.type === 'number' ? Number(v) : v }
      await onAdd(l, c, note, extraFields(x), debts.filter(d => d.creditor.trim() || usdNum(d.balance)).map(debtRow))
      toast(`${l.name.trim()} added`)
      setL(v => ({ ...BLANK, source: v.source })); setCustom({}); setNote('')    /* the source and campaign usually repeat: keep them */
      setX(v => ({ ...EXTRA, campaign: v.campaign })); setDebts([{ ...DEBT }])
      first.current?.focus()
    } catch (err) { toast((err as Error).message) } finally { setBusy(false) }
  }

  return (
    <form className="card intakeform" onSubmit={submit}>
      <h3 className="ihsec">Who they are</h3>
      <div className="two">
        <label className="field"><span>Full name *</span><input ref={first} value={l.name} onChange={set('name')} required autoFocus placeholder="First and last name" /></label>
        <label className="field"><span>Looking for</span>
          <select value={x.program} onChange={setx('program')}><option value="">–</option>{PROGRAMS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      </div>
      <div className="three">
        <label className="field"><span>Phone</span><input type="tel" value={l.phone} onChange={set('phone')} placeholder="+1 555…" /></label>
        <label className="field"><span>Email</span><input type="email" value={l.email} onChange={set('email')} /></label>
        <label className="field"><span>Date of birth</span><input type="date" value={x.dob} onChange={setx('dob')} /></label>
      </div>
      <label className="field"><span>Street address</span><input value={x.address} onChange={setx('address')} /></label>
      <div className="four">
        <label className="field"><span>City</span><input value={x.city} onChange={setx('city')} /></label>
        <label className="field"><span>State</span><select value={x.state} onChange={setx('state')}><option value="">–</option>{US_STATES.map(st => <option key={st}>{st}</option>)}</select></label>
        <label className="field"><span>ZIP</span><input value={x.zip} onChange={setx('zip')} inputMode="numeric" /></label>
        <label className="field"><span>Language</span><select value={x.language} onChange={setx('language')}><option value="">–</option>{LANGUAGES.map(v => <option key={v}>{v}</option>)}</select></label>
      </div>

      <h3 className="ihsec">Their situation</h3>
      <div className="three">
        <label className="field"><span>Work</span><select value={x.employment} onChange={setx('employment')}><option value="">–</option>{EMPLOYMENT.map(v => <option key={v}>{v}</option>)}</select></label>
        <label className="field"><span>Employer</span><input value={x.employer} onChange={setx('employer')} /></label>
        <label className="field"><span>What they do</span><input value={l.company} onChange={set('company')} placeholder="Job, if not employed" /></label>
      </div>
      <div className="three">
        <label className="field"><span>Monthly income after tax (USD)</span><input type="number" min="0" value={x.monthly_income} onChange={setx('monthly_income')} /></label>
        <label className="field"><span>Monthly living costs (USD)</span><input type="number" min="0" value={x.monthly_expenses} onChange={setx('monthly_expenses')} /></label>
        <label className="field"><span>Housing</span><select value={x.housing} onChange={setx('housing')}><option value="">–</option>{HOUSING.map(v => <option key={v}>{v}</option>)}</select></label>
      </div>
      <div className="three">
        <label className="field"><span>Hardship</span><select value={x.hardship} onChange={setx('hardship')}><option value="">–</option>{HARDSHIPS.map(v => <option key={v}>{v}</option>)}</select></label>
        <label className="field"><span>Bankruptcy</span><select value={x.bankruptcy} onChange={setx('bankruptcy')}><option value="">–</option>{BANKRUPTCY.map(v => <option key={v}>{v}</option>)}</select></label>
        <label className="field"><span>In a program before</span><input value={x.prior_program} onChange={setx('prior_program')} placeholder="Which, and when" /></label>
      </div>
      <label className="field"><span>What happened, in their words</span><textarea rows={2} value={x.hardship_note} onChange={setx('hardship_note')} /></label>

      <h3 className="ihsec">Their debts <small className="muted">{total ? `$${total.toLocaleString('en-US')} so far` : 'one line per debt'}</small></h3>
      <div className="debtrows">
        {debts.map((d, i) => (
          <div key={i} className="debtrow">
            <input aria-label="Creditor" placeholder="Creditor" value={d.creditor} onChange={e => setDebt(i, 'creditor', e.target.value)} />
            <select aria-label="Kind of debt" value={d.account_type} onChange={e => setDebt(i, 'account_type', e.target.value)}>{ACCOUNT_TYPES.map(t => <option key={t.name}>{t.name}</option>)}</select>
            <input aria-label="Balance in dollars" placeholder="Balance $" inputMode="decimal" value={d.balance} onChange={e => setDebt(i, 'balance', e.target.value)} />
            <input aria-label="Monthly payment in dollars" placeholder="Monthly $" inputMode="decimal" value={d.monthly_payment} onChange={e => setDebt(i, 'monthly_payment', e.target.value)} />
            <select aria-label="Status" value={d.status} onChange={e => setDebt(i, 'status', e.target.value)}><option value="">Status</option>{DEBT_STATUSES.map(v => <option key={v}>{v}</option>)}</select>
            <input aria-label="Last payment" type="date" title="Last payment" value={d.last_payment_on} onChange={e => setDebt(i, 'last_payment_on', e.target.value)} />
            <input aria-label="Collection agency" placeholder="Collector, if any" value={d.collector} onChange={e => setDebt(i, 'collector', e.target.value)} />
            <label className="debtsued"><input type="checkbox" checked={d.lawsuit} onChange={e => setDebt(i, 'lawsuit', e.target.checked)} /> Sued</label>
            <button type="button" className="satbtn" onClick={() => setDebts(ds => (ds.length > 1 ? ds.filter((_, j) => j !== i) : [{ ...DEBT }]))} aria-label="Remove this debt">✕</button>
          </div>
        ))}
        <button type="button" className="btn mini ghost" onClick={() => setDebts(ds => [...ds, { ...DEBT }])}>Add another debt</button>
      </div>

      <h3 className="ihsec">Consent and source</h3>
      <div className="three">
        <label className="field"><span>Source</span>
          <input list="intake-sources" value={l.source} onChange={set('source')} placeholder="Where it came from" />
          <datalist id="intake-sources">{SOURCES.map(v => <option key={v} value={v} />)}</datalist></label>
        <label className="field"><span>Campaign</span><input value={x.campaign} onChange={setx('campaign')} placeholder="Ad, list or partner" /></label>
        <label className="field"><span>Heard about us via</span><input value={x.heard_via} onChange={setx('heard_via')} /></label>
      </div>
      <div className="three">
        <label className="field"><span>Best time to call</span><select value={x.best_time} onChange={setx('best_time')}><option value="">–</option>{BEST_TIMES.map(v => <option key={v}>{v}</option>)}</select></label>
        <label className="check"><input type="checkbox" checked={x.consent_calls} onChange={e => setX(v => ({ ...v, consent_calls: e.target.checked }))} /><span>Agreed to be called about debt relief</span></label>
        <label className="check"><input type="checkbox" checked={x.consent_sms} onChange={e => setX(v => ({ ...v, consent_sms: e.target.checked }))} /><span>Agreed to texts</span></label>
      </div>
      <label className="field"><span>Deal value (JOD)</span><input type="number" min="0" value={l.value} onChange={set('value')} placeholder="0" /></label>
      {fields.length > 0 && (
        <div className="cfields">
          {fields.map(f => (
            <label key={f.id} className="field"><span>{f.label}</span>
              {f.type === 'select'
                ? <select value={custom[f.id] ?? ''} onChange={e => setCustom(c => ({ ...c, [f.id]: e.target.value }))}><option value="">–</option>{f.options.map(o => <option key={o}>{o}</option>)}</select>
                : <input type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'} value={custom[f.id] ?? ''} onChange={e => setCustom(c => ({ ...c, [f.id]: e.target.value }))} />}
            </label>
          ))}
        </div>
      )}
      <label className="field"><span>First note</span><textarea rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder="What they asked for, when to call back…" /></label>
      {same && (
        <p className="dupewarn" role="status">
          Already in the system: <button type="button" className="linkbtn" onClick={() => onOpen(same)}>{same.name}{same.company ? `, ${same.company}` : ''}</button> has this {digits(same.phone) === digits(l.phone) && l.phone ? 'phone number' : 'email'}. You can still add it.
        </p>
      )}
      {blocked && <p className="tnote">Choose who shares the leads before adding.</p>}
      <div className="rolefoot">
        <button className="btn" type="submit" disabled={busy || !l.name.trim() || blocked}>Add lead</button>
        <span className="muted kbdhint">Enter adds it and clears the form for the next one.</span>
      </div>
    </form>
  )
}

/* ------------------------------------------------------------------ many at once */
function ManyLeads({ dupe, onAdd, blocked }: { dupe: (l: Lead) => SalesRecord | undefined; onAdd: (l: Lead) => Promise<string>; blocked: boolean }) {
  const [text, setText] = useState('')
  const [skipDupes, setSkipDupes] = useState(true)
  const [busy, setBusy] = useState<number | null>(null)

  /* rows from a sheet: tabs (pasted from Excel or Sheets) or commas, in the order of COLS;
     a first row that reads like headings is skipped */
  const rows = useMemo(() => {
    /* trim the end only: a leading empty cell means the row has no name */
    const lines = text.split(/\r?\n/).map(x => x.replace(/\s+$/, '')).filter(x => x.trim())
    const parsed = lines.map(line => {
      const cells = (line.includes('\t') ? line.split('\t') : line.split(',')).map(c => c.trim())
      return Object.fromEntries(COLS.map((k, i) => [k, cells[i] ?? ''])) as Lead
    })
    if (parsed[0] && /^name$/i.test(parsed[0].name)) parsed.shift()
    return parsed.map(l => ({ l, ok: !!l.name, dup: dupe(l) }))
  }, [text, dupe])
  const take = rows.filter(r => r.ok && !(skipDupes && r.dup))

  async function run() {
    if (blocked || !take.length) return
    setBusy(0)
    let n = 0
    try {
      for (const r of take) { await onAdd(r.l); setBusy(++n) }
      toast(`${n} lead${n === 1 ? '' : 's'} added`); setText('')
    } catch (e) { toast(`${n} added, then: ${(e as Error).message}`) } finally { setBusy(null) }
  }

  return (
    <div className="card intakeform">
      <label className="field"><span>Paste rows from a sheet: name, what they do, phone, email, source, value</span>
        <textarea rows={7} value={text} onChange={e => setText(e.target.value)} className="mono"
          placeholder={'Lina Odeh, Jerash Media, +962 78 113 4729, lina@corp.jo, Website form, 3100\nOmar Saleh, , 0791234567, , Referral, '} /></label>
      {rows.length > 0 && (
        <div className="tscroll">
          <table className="tsheet pastepreview">
            <thead><tr><th>Name</th><th>What they do</th><th>Phone</th><th>Email</th><th>Source</th><th className="num">Value</th><th /></tr></thead>
            <tbody>
              {rows.slice(0, 50).map((r, i) => (
                <tr key={i} className={!r.ok || (skipDupes && r.dup) ? 'skip' : undefined}>
                  {COLS.map(k => <td key={k} className={k === 'value' ? 'num' : undefined}>{r.l[k] || <span className="muted">–</span>}</td>)}
                  <td>{!r.ok ? <span className="late">No name</span> : r.dup ? <span className="dupetag" title={`Matches ${r.dup.name}`}>Already in</span> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {blocked && <p className="tnote">Choose who shares the leads before adding.</p>}
      <div className="rolefoot">
        <button className="btn" disabled={!take.length || busy !== null || blocked} onClick={run}>
          {busy !== null ? `Adding ${busy} of ${take.length}…` : `Add ${take.length} lead${take.length === 1 ? '' : 's'}`}
        </button>
        <label className="perm compact"><input type="checkbox" checked={skipDupes} onChange={e => setSkipDupes(e.target.checked)} /><span><b>Skip ones already in the system</b></span></label>
      </div>
    </div>
  )
}
