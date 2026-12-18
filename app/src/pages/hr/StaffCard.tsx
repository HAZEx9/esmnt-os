// Quasar · designed and built by Haze
import { useMemo, useState } from 'react'
import { SWITCHES } from '../../domain/switches'
import { Link, useNavigate, useParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useMe } from '../../lib/auth'
import { useConduct } from '../../data/conduct'
import { warningLive } from '../../domain/sales'
import { Conduct } from './Conduct'
import { useFloorCtx, usePayData } from '../../data/books'
import { lastMonths, owed } from '../../domain/pay'
import { money, pct, usd } from '../../domain/money'
import { staffAdmin, useLogins, useMarkLeft, useRehire, useShifts, useUpdatePerson } from '../../data/people'
import { stageName, useApplications } from '../../data/recruitment'
import { canFilePay, isActive, isOwner, type Person } from '../../domain/people'
import { ageOn } from '../../domain/applicants'
import { daysInMonth, dur, longDate, todayYmd } from '../../domain/dates'
import { BADGES, badgeFor } from '../../domain/badges'
import { phoneCountry, spansFrom, splitName } from '../../domain/personfile'
import { ask } from '../../components/Ask'
import { toast } from '../../components/Toast'
import { Avatar } from '../../components/Avatar'
import { DSection, KV, Masked } from '../../components/FileParts'
import {
  CountryValue, DetailsCard, PersonFile, PFAction, PIcon, PFCols, PFHeader, PFMore, PFPanel, PFTabs, PhoneValue, StatusDrop, TimeInStatus,
  type PFSection, type PFTab, type StatusGroup,
} from '../../components/PersonFile'
import { EMPTY_FILE, openHrFile, useHrDocs, useHrFileAdmin, useHrFiles } from '../../data/hr'
import { arDate, DOC_KINDS, nextEmployeeNo, REST_DAYS, TEMPLATES, termEnd, type DocKind } from '../../domain/hrdocs'
import '../../styles/directory.css'
import '../../styles/recruit.css'
import '../../styles/applicant.css'
import '../../styles/crmlist.css'

/* HR › People › one member of staff, in the person file layout every file about a person
   shares: where they stand (on probation, active, left) in one pick, their Details and Time in
   status down the left, and the tabs every file has, then the staff file's own (job, the
   application they were hired from, their app login). Anyone may look; only full floor access
   may change things, as before. */

type Tab = 'history' | 'notes' | 'documents' | 'money' | 'calendar' | 'conduct' | 'details' | 'application' | 'access'

export function StaffCard() {
  const { id = '' } = useParams()
  return <Card key={id} id={id} />           // a fresh card (first tab, top of the page) for each person
}

function Card({ id }: { id: string }) {
  const me = useMe()
  const p = me.everyone.find(x => x.id === id)
  const back = me.pages === null || me.pages.has('/hr/people') ? '/hr/people' : '/hr/directory'
  if (!p) return (
    <div className="page applicant">
      <Link className="backlink" to={back}>← Back</Link>
      <p className="bempty">Nobody with this id is on record.</p>
    </div>
  )
  return <File p={p} back={back} />
}

function File({ p, back }: { p: Person; back: string }) {
  const me = useMe()
  const nav = useNavigate()
  const [tab, setTab] = useState<Tab>('history')
  const shifts = useShifts().data ?? []
  const markLeft = useMarkLeft()
  const rehire = useRehire()
  const edit = me.can.full
  const seeHr = me.can.full || p.id === me.person?.id
  const hrFiles = useHrFiles(seeHr)
  const hr = hrFiles.data?.[p.id]
  const docs = useHrDocs(seeHr).data?.filter(d => d.person_id === p.id) ?? []
  const gone = !isActive(p)
  const shift = shifts.find(s => s.id === p.shift_id)
  const manager = p.manager_id ? me.everyone.find(x => x.id === p.manager_id) : null
  const today = todayYmd()
  const onProbation = !gone && !!hr?.probation_end && hr.probation_end >= today
  const sections = useSections(p, seeHr)
  const conduct = useConduct()
  const liveWarnings = (conduct.data?.warnings ?? []).filter(w => w.person_id === p.id && w.kind === 'written' && warningLive(w, new Date())).length

  /* how complete their record is: what HR needs on file */
  const items = [
    { name: 'Employee number', done: !!hr?.employee_no }, { name: 'ID number', done: !!hr?.id_number },
    { name: 'Email', done: !!p.email }, { name: 'Phone', done: !!p.phone }, { name: 'Date of birth', done: !!p.dob },
    { name: 'Start date', done: !!p.start_date }, { name: 'Reports to someone', done: !!p.manager_id || isOwner(me.people, p.id) },
  ]
  const done = items.filter(i => i.done).length

  /* leaving is recorded, not deleted: the register keeps them, their records keep their name */
  async function leave() {
    if (p.id === me.person?.id) { toast('You cannot mark yourself as left.'); return }
    const v = await ask({
      title: `${p.name} is leaving`, ok: 'Mark as left',
      intro: 'They come off the floor, the chart and the pickers, and lose their app login. Anyone reporting to them moves up to their manager; their desk is freed. Their record stays in HR › People.',
      fields: [
        { name: 'end', label: 'Last day', type: 'date', value: todayYmd(), required: true },
        { name: 'reason', label: 'Reason', placeholder: 'Resigned, contract ended, moved abroad…' },
      ],
    })
    if (!v) return
    try {
      try { await staffAdmin({ action: 'remove', person_id: p.id }) } catch { /* no login to remove */ }
      await markLeft(p, v.end, v.reason.trim())
      toast(`${p.name} marked as left`)
    } catch (e) { toast((e as Error).message) }
  }
  async function rehireThem() {
    const v = await ask({ title: `Rehire ${p.name}?`, intro: 'They come back on the floor and in the pickers. Set up their app login again under Access & login.', ok: 'Rehire',
      fields: [{ name: 'start', label: 'Start date', type: 'date', value: todayYmd(), required: true }] })
    if (v) rehire(p, v.start).then(() => toast(`${p.name} is back on the staff`)).catch(e => toast(e.message))
  }

  /* where they stand: on probation and active follow the HR file's dates; leaving and coming back are actions */
  const groups: StatusGroup[] = [
    { id: 'employed', name: 'Employed', color: 'var(--ok)', statuses: [{ id: 'probation', name: 'On probation' }, { id: 'active', name: 'Active' }] },
    { id: 'left', name: 'Left', color: 'var(--bad)', statuses: [{ id: 'left', name: p.left_reason ? `Left · ${p.left_reason}` : 'Left' }] },
  ]
  function pick(stage: string) {
    if (stage === 'left' && !gone) return leave()
    if (stage === 'employed' && gone) return rehireThem()
    toast('Probation and active follow the dates in their HR file.')
  }
  const spans = useMemo(() => {
    const start = p.start_date ? `${p.start_date}T09:00:00` : null
    if (!start) return []
    const marks: { label: string; tone?: string; at: string }[] = []
    if (hr?.probation_end && hr.probation_end > p.start_date!) marks.push({ label: 'Active', tone: 'ok', at: `${hr.probation_end}T09:00:00` })
    if (gone && p.end_date) marks.push({ label: 'Left', tone: 'bad', at: `${p.end_date}T17:00:00` })
    const first = hr?.probation_end && hr.probation_end > p.start_date! ? 'On probation' : 'Active'
    return spansFrom({ label: first, tone: first === 'Active' ? 'ok' : undefined, at: start }, marks.filter(m => m.at <= new Date().toISOString()))
  }, [p.start_date, p.end_date, gone, hr?.probation_end])

  /* what has happened to them, from what is on file */
  const history = [
    ...(p.start_date ? [{ at: p.start_date, what: `Started${p.title ? ` as ${p.title}` : ''}`, by: '' }] : []),
    ...docs.map(d => ({ at: d.issued_on, what: `${TEMPLATES[d.kind]?.title ?? d.title}${d.doc_no ? ` · ${d.doc_no}` : ''}`, by: d.issued_by ? me.everyone.find(x => x.id === d.issued_by)?.name ?? '' : '' })),
    ...(gone && p.end_date ? [{ at: p.end_date, what: `Left${p.left_reason ? ` · ${p.left_reason}` : ''}`, by: '' }] : []),
  ].sort((a, b) => b.at.localeCompare(a.at))
  const coming = [
    ...(hr?.probation_end && hr.probation_end >= today ? [{ at: hr.probation_end, what: 'Probation ends' }] : []),
    ...(hr?.contract_end && hr.contract_end >= today ? [{ at: hr.contract_end, what: 'Contract ends' }] : []),
  ].sort((a, b) => a.at.localeCompare(b.at))

  const tabs: PFTab<Tab>[] = [
    { id: 'history', name: 'History', icon: 'history', count: history.length },
    { id: 'notes', name: 'Notes', icon: 'notes', count: p.note ? 1 : 0 },
    { id: 'documents', name: 'Docs', icon: 'docs', count: docs.length },
    { id: 'money', name: 'Money', icon: 'money' },
    { id: 'calendar', name: 'Calendar', icon: 'calendar', count: coming.length },
    { id: 'conduct', name: 'Conduct', icon: 'scale', count: liveWarnings, bad: liveWarnings > 0, extra: true },
    { id: 'details', name: 'Job', icon: 'case', extra: true },
    { id: 'application', name: 'Application', icon: 'details', extra: true },
    ...(me.can.full ? [{ id: 'access' as Tab, name: 'Access & login', icon: 'key' as const, extra: true }] : []),
  ]

  return (
    <PersonFile className="applicant staff">
      <PFHeader back={back === '/hr/people' ? 'People' : 'Directory'} onBack={() => nav(back)} name={p.name}
        code={hr?.employee_no ? `Emp. ${hr.employee_no}` : null} recordNo={recordNo(p.record_no)}
        avatar={<Avatar id={p.id} name={p.name} size={48} />}
        sub={<>
          {p.badge && <span aria-label={`Badge ${badgeFor(p.id, p.badge)}`}>{badgeFor(p.id, p.badge)}</span>}
          <span>{p.title || 'No title yet'}{shift ? ` · ${shift.name}` : ''}{manager ? ` · reports to ${manager.name}` : ''}{p.start_date ? ` · since ${longDate(p.start_date)}` : ''}</span>
          {p.alias && p.real_name && p.real_name !== p.name && <span>Real name {p.real_name}</span>}
          <span className="pfchip quiet" title={items.map(i => `${i.done ? '✓' : '○'} ${i.name}`).join('\n')}>Record {done}/{items.length}</span>
          {!edit && <span className="pfchip quiet">View only</span>}
        </>}
        actions={<>
          {p.email && <PFAction icon="mail" href={`mailto:${p.email}`} title={`Opens your mail app to ${p.email}`}>Email</PFAction>}
          {edit && gone && <PFAction icon="check" tone="ok" onClick={rehireThem}>Rehire</PFAction>}
          <PFMore items={[{ label: 'Mark as left', tone: 'bad', hidden: !edit || gone || p.id === me.person?.id, onClick: leave }]} />
        </>} />

      <PFCols side={<>
        <StatusDrop groups={groups} stage={gone ? 'left' : 'employed'} status={gone ? 'left' : onProbation ? 'probation' : 'active'} disabled={!edit} onPick={pick} />
        <DetailsCard sections={sections} />
        <TimeInStatus spans={spans} />
      </>}>
        <PFTabs tabs={tabs} tab={tab} onTab={setTab} />
        {tab === 'history' && (
          <PFPanel title="History" icon="history">
            {history.length ? (
              <ul className="pflist">{history.map((h, i) => <li key={i}><span className="pfwhen">{longDate(h.at)}</span><div className="pfwhat"><span dir="auto">{h.what}</span>{h.by && <small>{h.by}</small>}</div></li>)}</ul>
            ) : <p className="bempty">Nothing on file yet.</p>}
          </PFPanel>
        )}
        {tab === 'notes' && <PFPanel title="Notes" icon="notes"><Notes p={p} /></PFPanel>}
        {tab === 'documents' && <>
          <PFPanel title="Documents" icon="docs"><Documents p={p} /></PFPanel>
        </>}
        {tab === 'money' && <MoneyTab p={p} />}
        {tab === 'calendar' && (
          <PFPanel title="Calendar" icon="calendar">
            <ul className="pflist">
              <li><span className="pfwhen">Every working day</span><div className="pfwhat">{shift ? `${shift.name} · ${shift.start_time.slice(0, 5)} to ${shift.end_time.slice(0, 5)}` : 'No shift set'}{hr?.rest_day && <small dir="rtl">{hr.rest_day}</small>}</div></li>
              {coming.map(c => <li key={c.what}><span className="pfwhen">{longDate(c.at)}</span><div className="pfwhat">{c.what}</div></li>)}
            </ul>
          </PFPanel>
        )}
        {tab === 'conduct' && <PFPanel title="Conduct" icon="scale"><Conduct fixed={p.id} /></PFPanel>}
        {tab === 'details' && <PFPanel title="Job" icon="case"><Details p={p} /></PFPanel>}
        {tab === 'application' && <PFPanel title="Application" icon="details"><Application p={p} /></PFPanel>}
        {tab === 'access' && me.can.full && <PFPanel title="Access & login" icon="key"><Access p={p} /></PFPanel>}
      </PFCols>
    </PersonFile>
  )
}

/** the record number as it is shown: five digits at least */
const recordNo = (n: number | null | undefined) => (n ? String(n).padStart(5, '0') : null)

/* changes go through here: on screen at once, rolled back if the database says no */
function useSave(p: Person) {
  const update = useUpdatePerson()
  return (patch: Partial<Person>, ok = 'Saved') => update.mutate({ id: p.id, patch }, { onSuccess: () => toast(ok), onError: e => toast(e.message) })
}
const dmy = (s: string | null | undefined) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '-')

/* ------------------------------------------------------------------ the Details card */
function useSections(p: Person, seeHr: boolean): PFSection[] {
  const me = useMe()
  const save = useSave(p)
  const shifts = useShifts().data ?? []
  const files = useHrFiles(seeHr)
  const admin = useHrFileAdmin()
  const edit = me.can.full
  const shift = shifts.find(s => s.id === p.shift_id)
  const manager = p.manager_id ? me.everyone.find(x => x.id === p.manager_id) : null
  const age = ageOn(p.dob)
  const { first, last } = splitName(p.real_name ?? p.name)

  async function editContact() {
    const v = await ask({
      title: 'Name & contact', ok: 'Save',
      fields: [
        { name: 'alias', label: 'Alias (the name everyone sees)', value: p.alias ?? '', placeholder: 'Empty: the real name is shown' },
        { name: 'name', label: 'Real name (HR only)', value: p.real_name ?? p.name, required: true },
        { name: 'email', label: 'Email', type: 'email', value: p.email ?? '', placeholder: 'name@company.com', pair: true },
        { name: 'phone', label: 'Phone', value: p.phone ?? '', placeholder: '+962 7…', pair: true },
      ],
    })
    if (v) save({ alias: v.alias || null, real_name: v.name, email: v.email || null, phone: v.phone || null })
  }
  /* everything in Profile is edited here (Haze: "I need to be able to edit everything") */
  const underMe = (x: Person) => { let q: Person | undefined = x, g = 0; while (q?.manager_id && g++ < 50) { if (q.manager_id === p.id) return true; q = me.everyone.find(y => y.id === q!.manager_id) } return false }
  async function editProfile() {
    const v = await ask({
      title: 'Profile', ok: 'Save',
      fields: [
        { name: 'title', label: 'Job title', value: p.title ?? '', placeholder: 'Sales agent', pair: true },
        { name: 'manager', label: 'Reports to', type: 'select', value: p.manager_id ?? '', pair: true,
          options: [{ value: '', label: 'Top of the chart' }, ...me.people.filter(o => o.id !== p.id && !underMe(o)).map(o => ({ value: o.id, label: o.name }))] },
        { name: 'shift', label: 'Shift', type: 'select', value: p.shift_id ?? shifts[0]?.id ?? '', options: shifts.map(s => ({ value: s.id, label: `${s.name} - ${s.start_time} to ${s.end_time}` })) },
        { name: 'start', label: 'Started', type: 'date', value: p.start_date ?? '', pair: true },
        { name: 'dob', label: 'Date of birth', type: 'date', value: p.dob ?? '', pair: true },
        ...(!isActive(p) ? [
          { name: 'end', label: 'Left on', type: 'date' as const, value: p.end_date ?? '', pair: true },
          { name: 'reason', label: 'Why they left', value: p.left_reason ?? '', pair: true },
        ] : []),
      ],
    })
    if (!v) return
    save({
      title: v.title || null, manager_id: v.manager || null, shift_id: v.shift || p.shift_id, start_date: v.start || null, dob: v.dob || null,
      ...(!isActive(p) ? { end_date: v.end || p.end_date, left_reason: v.reason } : {}),
    })
  }

  const out: PFSection[] = [
    { title: 'Name & contact', icon: 'person', onEdit: edit ? editContact : undefined, fields: [
      { label: 'Alias', value: p.alias, hint: 'The name everyone sees in Quasar', wide: true },
      { label: 'First name', value: first }, { label: 'Last name', value: last },
      { label: 'Email', value: p.email ? <Masked value={p.email} /> : null },
      { label: 'Phone', value: p.phone ? <PhoneValue phone={p.phone} /> : null },
      { label: 'Phone country', value: phoneCountry(p.phone) ? <CountryValue phone={p.phone} /> : null, hint: 'From the phone code, not nationality', wide: true },
    ] },
    { title: 'Profile', icon: 'case', onEdit: edit ? editProfile : undefined, fields: [
      { label: 'Job title', value: p.title }, { label: 'Reports to', value: manager ? manager.name : 'Top of the chart' },
      { label: 'Shift', value: shift ? `${shift.name} · ${shift.start_time.slice(0, 5)}-${shift.end_time.slice(0, 5)}` : null },
      { label: 'Started', value: p.start_date ? dmy(p.start_date) : null },
      { label: 'Date of birth', value: p.dob ? <>{dmy(p.dob)} <span className="agechip">{age}</span></> : null },
      ...(!isActive(p) ? [{ label: 'Left', value: `${dmy(p.end_date)}${p.left_reason ? ` · ${p.left_reason}` : ''}`, wide: true }] : []),
    ] },
  ]
  if (!seeHr || !files.data) return out

  /* the HR file: what the contract and the letters are filled from (HR › Documents) */
  const f = files.data[p.id] ?? EMPTY_FILE(p.id)
  async function editHr() {
    const start = f.contract_start ?? p.start_date ?? ''
    const v = await ask({
      title: 'HR file', ok: 'Save', intro: 'What the contract, warnings and letters are filled from. Arabic as it should print.',
      fields: [
        { name: 'employee_no', label: 'Employee number', value: f.employee_no ?? nextEmployeeNo(Object.values(files.data!).map(x => x.employee_no)), required: true, pair: true },
        { name: 'id_number', label: 'National or passport number', value: f.id_number, pair: true },
        { name: 'name_ar', label: 'Name in Arabic (four parts, as on their ID)', value: f.name_ar },
        { name: 'title_ar', label: 'Job title in Arabic', value: f.title_ar, placeholder: 'وكيل مبيعات', pair: true },
        { name: 'department', label: 'Department in Arabic', value: f.department, placeholder: 'المبيعات', pair: true },
        { name: 'nationality', label: 'Nationality in Arabic', value: f.nationality, placeholder: 'أردني', pair: true },
        { name: 'rest_day', label: 'Weekly day off', type: 'select', value: f.rest_day || REST_DAYS[0], options: REST_DAYS.map(d => ({ value: d, label: d })), pair: true },
        { name: 'address', label: 'Address', value: f.address },
        { name: 'contract_start', label: 'Contract start', type: 'date', value: start, pair: true },
        { name: 'contract_end', label: 'Contract end', type: 'date', value: f.contract_end ?? (start ? termEnd(start, 6) : ''), pair: true },
        { name: 'probation_end', label: 'Probation ends (three months at most)', type: 'date', value: f.probation_end ?? (start ? termEnd(start, 3) : '') },
      ],
      validate: v => v.contract_end && v.contract_start && v.contract_end <= v.contract_start ? 'The contract ends before it starts.' : '',
    })
    if (!v) return
    admin.save({ person_id: p.id, ...v, contract_start: v.contract_start || null, contract_end: v.contract_end || null, probation_end: v.probation_end || null })
      .then(() => toast('Saved')).catch(e => toast(e.message))
  }
  function upload() {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'application/pdf,image/*' })
    input.onchange = () => { const x = input.files?.[0]; if (x) admin.uploadId(f, x).then(() => toast('ID copy kept on file')).catch(e => toast(e.message)) }
    input.click()
  }
  out.push({ title: 'HR file', icon: 'key', onEdit: edit ? editHr : undefined, fields: [
    { label: 'Employee number', value: f.employee_no }, { label: 'ID number', value: f.id_number ? <Masked value={f.id_number} /> : null },
    { label: 'Name in Arabic', value: f.name_ar ? <span dir="rtl">{f.name_ar}</span> : null, wide: true },
    { label: 'Title and department', value: [f.title_ar, f.department].filter(Boolean).length ? <span dir="rtl">{[f.title_ar, f.department].filter(Boolean).join(' · ')}</span> : null, wide: true },
    { label: 'Nationality', value: f.nationality ? <span dir="rtl">{f.nationality}</span> : null }, { label: 'Day off', value: f.rest_day ? <span dir="rtl">{f.rest_day}</span> : null },
    { label: 'Address', value: f.address ? <Masked value={f.address} /> : null, wide: true },
    { label: 'Contract', value: f.contract_start ? `${arDate(f.contract_start)} to ${arDate(f.contract_end)}` : null, wide: true },
    { label: 'Probation ends', value: arDate(f.probation_end) || null },
    { label: 'ID copy', value: <>{f.id_doc_path ? <button className="linkbtn" onClick={() => openHrFile(f.id_doc_path!).catch(e => toast(e.message))}>View</button> : 'Not on file'}
      {me.can.full && <> · <button className="linkbtn" onClick={upload}>{f.id_doc_path ? 'Replace' : 'Upload'}</button></>}</> },
  ] })
  return out
}

/* ------------------------------------------------------------------ Documents */
function Documents({ p }: { p: Person }) {
  const me = useMe()
  const nav = useNavigate()
  const docs = useHrDocs()
  if (!docs.data) return <div className="sk sk-card" />
  const mine = docs.data.filter(d => d.person_id === p.id).sort((a, b) => b.issued_on.localeCompare(a.issued_on))
  const delivered = { '': 'Not delivered yet', signed: 'Signed', refused: 'Refused, witnessed' }
  const count = (k: DocKind) => mine.filter(d => d.kind === k).length
  return (
    <div className="pfdocs">
      {/* pick a template: it opens filled in from this file, ready to check, print and keep */}
      {me.can.full && (
        <>
          <div className="pfdocshead"><b>New document</b><small>Pick one. It opens filled in from {p.name.split(' ')[0]}'s file, ready to check and print.</small></div>
          <div className="pfdocpick">
            {DOC_KINDS.map(k => (
              <button key={k} className="pfdoct" onClick={() => nav(`/hr/documents?p=${p.id}&kind=${k}`)}>
                <span className="pfdocic"><PIcon name="docs" size={16} /></span>
                <span className="pfdocname"><b dir="rtl" lang="ar">{TEMPLATES[k].title}</b><small>{TEMPLATES[k].name}{count(k) ? ` · ${count(k)} on file` : ''}</small></span>
              </button>
            ))}
          </div>
        </>
      )}
      <div className="pfdocshead"><b>On file</b><small>{mine.length ? `${mine.length} document${mine.length === 1 ? '' : 's'}` : 'Nothing printed yet'}</small></div>
      {mine.length ? (
        <ul className="pflist">
          {mine.map(d => (
            <li key={d.id}>
              <span className="pfwhen">{dmy(d.issued_on)}</span>
              <div className="pfwhat"><span dir="rtl" lang="ar">{TEMPLATES[d.kind]?.title ?? d.title}</span>
                <small>{d.doc_no || 'No number'} · {delivered[d.delivery]}</small></div>
              {d.scan_path && <button className="btn mini ghost" onClick={() => openHrFile(d.scan_path!).catch(e => toast(e.message))}>Signed copy</button>}
              {me.can.full && <button className="btn mini ghost" onClick={() => nav(`/hr/documents?p=${p.id}&kind=${d.kind}`)}>Open</button>}
            </li>
          ))}
        </ul>
      ) : <p className="bempty">Nothing printed for {p.name.split(' ')[0]} yet.</p>}
    </div>
  )
}

/* ------------------------------------------------------------------ Money */
/* What they are owed, month by month: basic pay less any deductions for time not worked,
   overtime, commission (after conduct docks) and wheel winnings, the same figures as
   Books › What you are owed, for this person only. Payroll and the person themselves see it. */
function MoneyTab({ p }: { p: Person }) {
  const me = useMe()
  const months = lastMonths(6)
  const [period, setPeriod] = useState(months[months.length - 1])
  const from = `${months[0]}-01`
  const last = months[months.length - 1]
  const [ly, lm] = last.split('-').map(Number)
  const ctx = useFloorCtx(from, `${last}-${String(daysInMonth(ly, lm - 1)).padStart(2, '0')}`)
  const pay = usePayData()
  const allowed = me.can.full || p.id === me.person?.id || canFilePay(me.people, me.person?.id ?? '')
  if (!allowed) return <PFPanel title="Money" icon="money"><p className="bempty">Pay is shown to {p.name.split(' ')[0]}, payroll and whoever runs the floor.</p></PFPanel>
  if (!ctx || !pay) return <PFPanel title="Money" icon="money"><div className="sk sk-card" /></PFPanel>

  const w = owed(ctx, pay, p.id, period)
  const filings = pay.filings.filter(f => f.person_id === p.id).sort((a, b) => b.period.localeCompare(a.period) || b.created_at.localeCompare(a.created_at))
  const rows = [...months].reverse().map(m => ({ m, o: owed(ctx, pay, p.id, m) }))
  const monthName = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
  const name = (id: string | null) => me.everyone.find(x => x.id === id)?.name ?? '-'

  return (
    <>
      <PFPanel title="Money" icon="money" actions={
        <select className="input pfmonth" aria-label="Month" value={period} onChange={e => setPeriod(e.target.value)}>
          {[...months].reverse().map(m => <option key={m} value={m}>{monthName(m)}</option>)}
        </select>}>
        <div className="pfmoney">
          <div className="lead"><small>Owed for {monthName(period)}</small><b>{money(w.jod)}</b>
            <span>{w.comm > 0 ? `+ ${usd(w.comm)} commission · ${money(w.total)} all in` : 'No commission this month'}</span></div>
          <div><small>Basic pay</small><b>{money(w.basePaid)}</b><span>{w.base ? `${money(w.base)} a month` : 'Not set in Books › Payroll'}</span></div>
          <div className={w.ded.value ? 'bad' : ''}><small>Deductions</small><b>{w.ded.value ? `−${money(w.ded.value)}` : money(0)}</b>
            <span>{w.ded.value ? `${dur(w.ded.sf.short)} of scheduled time not worked${w.ded.sf.absent ? ` · ${w.ded.sf.absent} day${w.ded.sf.absent === 1 ? '' : 's'} absent` : ''}` : 'Full hours worked'}</span></div>
          <div><small>Overtime</small><b>{money(w.ot.v125 + w.ot.v150)}</b><span>{dur(w.ot.m125)} at 125% · {dur(w.ot.m150)} at 150%</span></div>
          <div><small>Commission</small><b>{usd(w.comm)}</b><span>{w.commDock ? `${usd(w.commGross)} earned, ${pct(w.dockPct)} docked for warnings` : w.pending ? `${usd(w.pending)} waiting for approval` : 'Approved this month'}</span></div>
          {(SWITCHES.wheel || w.prize > 0) && <div><small>Wheel winnings</small><b>{money(w.prize)}</b><span>{w.prizeWins.length ? w.prizeWins.map(x => x.prize).join(', ') : 'Nothing won'}</span></div>}
        </div>
      </PFPanel>

      <PFPanel title="Last six months" icon="calendar">
        <div className="crmtable flat">
          <table>
            <thead><tr><th>Month</th><th className="num">Basic</th><th className="num">Deductions</th><th className="num">Overtime</th><th className="num">Commission</th><th className="num">Owed</th></tr></thead>
            <tbody>
              {rows.map(({ m, o }) => (
                <tr key={m} className={m === period ? 'picked' : ''} onClick={() => setPeriod(m)}>
                  <td>{monthName(m)}</td><td className="num">{money(o.basePaid)}</td>
                  <td className={`num${o.ded.value ? ' bad' : ''}`}>{o.ded.value ? `−${money(o.ded.value)}` : '–'}</td>
                  <td className="num">{o.ot.v125 + o.ot.v150 ? money(o.ot.v125 + o.ot.v150) : '–'}</td>
                  <td className="num">{o.comm ? usd(o.comm) : '–'}</td><td className="num"><b>{money(o.total)}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PFPanel>

      <PFPanel title="Commission filed" icon="docs">
        {filings.length ? (
          <ul className="pflist">
            {filings.slice(0, 12).map(f => (
              <li key={f.id}>
                <span className="pfwhen">{monthName(f.period)}</span>
                <div className="pfwhat">{f.label || `${f.deals} deal${f.deals === 1 ? '' : 's'}`}<small>{f.deals} deal{f.deals === 1 ? '' : 's'} at {usd(f.rate_usd)} · filed by {name(f.filed_by)}</small></div>
                <span className={`pfchip${f.status === 'approved' ? ' ok' : f.status === 'rejected' ? ' bad' : ' quiet'}`}>{f.status === 'approved' ? 'Approved' : f.status === 'rejected' ? 'Rejected' : 'Waiting'}</span>
                <b className="pfamt">{usd(f.amount_usd)}</b>
              </li>
            ))}
          </ul>
        ) : <p className="bempty">No commission filed for {p.name.split(' ')[0]} yet.</p>}
        <p className="pfnote">Gross figures, as in Books: tax and social security are not taken off. Overtime is valued from basic pay ÷ 240 (Art. 59).</p>
      </PFPanel>
    </>
  )
}

/* ------------------------------------------------------------------ Details */
function Details({ p }: { p: Person }) {
  const me = useMe()
  const shifts = useShifts().data ?? []
  const save = useSave(p)
  const edit = me.can.full
  const shift = shifts.find(s => s.id === p.shift_id)
  const manager = p.manager_id ? me.everyone.find(x => x.id === p.manager_id) : null
  const badge = badgeFor(p.id, p.badge)
  /* nobody may report to someone below them in the chart */
  const underMe = (x: Person) => { let q: Person | undefined = x, g = 0; while (q?.manager_id && g++ < 50) { if (q.manager_id === p.id) return true; q = me.everyone.find(y => y.id === q!.manager_id) } return false }

  async function editJob() {
    const v = await ask({
      title: 'Job', ok: 'Save',
      fields: [
        { name: 'title', label: 'Job title', value: p.title ?? '' },
        { name: 'manager', label: 'Reports to', type: 'select', value: p.manager_id ?? '', options: [{ value: '', label: 'Top of the chart' }, ...me.people.filter(o => o.id !== p.id && !underMe(o)).map(o => ({ value: o.id, label: o.name }))] },
        { name: 'shift', label: 'Shift', type: 'select', value: p.shift_id ?? shifts[0]?.id, options: shifts.map(s => ({ value: s.id, label: `${s.name} - ${s.start_time} to ${s.end_time}` })) },
        { name: 'start', label: 'Started', type: 'date', value: p.start_date ?? '' },
      ],
    })
    if (v) save({ title: v.title || null, manager_id: v.manager || null, shift_id: v.shift || p.shift_id, start_date: v.start || null })
  }

  return (
    <div className="details">
      <DSection title="Job" onEdit={edit ? editJob : undefined}>
        <KV k="Job title" v={p.title || '-'} />
        <KV k="Reports to" v={manager ? manager.name : 'Top of the chart'} />
        <KV k="Shift" v={shift ? `${shift.name} · ${shift.start_time.slice(0, 5)}-${shift.end_time.slice(0, 5)}` : '-'} />
        <KV k="Started" v={dmy(p.start_date)} />
        <KV k="Status" v={isActive(p) ? 'Active' : `Left ${dmy(p.end_date)}${p.left_reason ? ` · ${p.left_reason}` : ''}`} />
      </DSection>
      <DSection title="Permissions">
        <KV k="Payroll and commission" v={canFilePay(me.people, p.id) ? 'Can file' : 'No'} />
        <KV k="Owner" v={isOwner(me.people, p.id) ? 'Yes - every permission' : 'No'} />
        {me.can.supervise && (
          <label className="check"><input type="checkbox" checked={canFilePay(me.people, p.id)} onChange={e => save({ payroll: e.target.checked })} />
            <span>Can file payroll and commission</span></label>
        )}
        {me.can.owner && (
          <label className="check"><input type="checkbox" checked={isOwner(me.people, p.id)} disabled={p.id === me.person?.id} onChange={e => save({ owner: e.target.checked })} />
            <span>Owner - every permission, whoever reports to them</span></label>
        )}
      </DSection>
      <section className="dsec wide">
        <div className="dhead"><h3>Mission control badge</h3></div>
        <div className="badgepick">
          {BADGES.map(b => (
            <button key={b} type="button" className={`bpick${badge === b && p.badge ? ' on' : ''}`} disabled={!edit}
              onClick={() => save({ badge: p.badge === b ? null : b })}>{b}</button>
          ))}
        </div>
      </section>
    </div>
  )
}

/* ------------------------------------------------------------------ Application */
function Application({ p }: { p: Person }) {
  const me = useMe()
  const nav = useNavigate()
  const apps = useApplications(me.can.full)
  if (!me.can.full) return <p className="bempty">Applications are kept for whoever runs the floor.</p>
  if (!apps.data) return <div className="sk sk-card" />
  const a = apps.data.find(x => x.person_id === p.id)
  if (!a) return <p className="bempty">{p.name.split(' ')[0]} was not hired through Recruitment here, so there is no application on file.</p>
  return (
    <div className="details">
      <DSection title="Their application">
        <KV k="Applied for" v={a.position} />
        <KV k="Applied" v={dmy(a.created_at)} />
        <KV k="Heard about us from" v={a.source || '-'} />
        <KV k="Stage" v={`${stageName(a.stage)}${a.status ? ` · ${a.status}` : ''}`} />
      </DSection>
      <section className="dsec">
        <div className="dhead"><h3>The full file</h3></div>
        <p className="muted" style={{ margin: '0 0 var(--s2)', fontSize: 'var(--fs-sm)' }}>Their recording, resume, scorecard and the history of how they were hired.</p>
        <button className="btn" onClick={() => nav(`/hr/recruitment/${a.id}`)}>Open applicant file</button>
      </section>
    </div>
  )
}

/* ------------------------------------------------------------------ Access & login */
function suggestPassword() {
  const abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from(crypto.getRandomValues(new Uint32Array(12)), n => abc[n % abc.length]).join('')
}

function Access({ p }: { p: Person }) {
  const me = useMe()
  const qc = useQueryClient()
  const logins = useLogins(true)
  const email = logins.data?.[p.id]
  const run = async (body: Record<string, string>, ok: string) => {
    try { await staffAdmin(body); toast(ok); qc.invalidateQueries({ queryKey: ['logins'] }) } catch (e) { toast((e as Error).message) }
  }
  async function create() {
    const v = await ask({
      title: `App login for ${p.name}`, ok: 'Create login',
      intro: `Give ${p.name} this email and password. They can change the password once signed in.`,
      fields: [
        { name: 'email', label: 'Email', type: 'email', value: p.email ?? '', required: true },
        { name: 'password', label: 'Password', value: suggestPassword(), required: true },
      ],
      validate: v => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email) ? 'That email does not look right.' : v.password.length < 12 ? 'The password needs at least 12 characters.' : '',
    })
    if (v) run({ action: 'create', person_id: p.id, email: v.email, password: v.password }, `Login created for ${p.name}`)
  }
  async function reset() {
    const v = await ask({
      title: `New password for ${p.name}`, ok: 'Set password',
      fields: [{ name: 'password', label: 'Password', value: suggestPassword(), required: true }],
      validate: v => v.password.length < 12 ? 'The password needs at least 12 characters.' : '',
    })
    if (v) run({ action: 'reset', person_id: p.id, password: v.password }, `New password set for ${p.name}`)
  }
  async function remove() {
    const v = await ask({ title: `Remove ${p.name}'s login?`, intro: 'They will not be able to sign in. Their records stay.', ok: 'Remove login', fields: [] })
    if (v) run({ action: 'remove', person_id: p.id }, 'Login removed')
  }

  if (!isActive(p)) return <p className="bempty">{p.name.split(' ')[0]} has left, so there is no app login. Rehire them to set one up again.</p>
  return (
    <div className="details">
      <DSection title="App login">
        <KV k="Signs in as" v={logins.isLoading ? 'Checking…' : logins.error ? `Could not check: ${(logins.error as Error).message}` : email ?? 'No login yet, so they cannot sign in.'} />
        {!logins.isLoading && !logins.error && (
          <div className="loginacts">
            {email ? <>
              <button type="button" className="btn ghost mini" onClick={reset}>Set a new password</button>
              {p.id !== me.person?.id && <button type="button" className="btn danger mini" onClick={remove}>Remove login</button>}
            </> : <button type="button" className="btn mini" onClick={create}>Create login</button>}
          </div>
        )}
      </DSection>
      <DSection title="Roles and pages">
        <p className="muted" style={{ margin: 0, fontSize: 'var(--fs-sm)' }}>Their role, the pages they may open, and which devices they may use are set in Admin › Users.</p>
        {me.can.users && <Link className="btn ghost mini" to="/admin/users">Open Admin › Users</Link>}
      </DSection>
    </div>
  )
}

/* ------------------------------------------------------------------ Notes */
function Notes({ p }: { p: Person }) {
  const me = useMe()
  const save = useSave(p)
  const [d, setD] = useState<string | null>(null)
  const value = d ?? p.note ?? ''
  return (
    <div className="extra">
      <label className="field"><span>Notes on {p.name.split(' ')[0]}</span>
        <textarea rows={6} value={value} disabled={!me.can.full} placeholder="Anything HR should know: arrangements, history, reminders"
          onChange={e => setD(e.target.value)} onBlur={() => { if (d !== null && d.trim() !== (p.note ?? '')) save({ note: d.trim() || null }); setD(null) }} />
      </label>
      {!me.can.full && <p className="muted" style={{ margin: 0, fontSize: 'var(--fs-sm)' }}>View only.</p>}
    </div>
  )
}
