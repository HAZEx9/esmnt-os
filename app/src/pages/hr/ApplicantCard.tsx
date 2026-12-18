// Quasar · designed and built by Haze
import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useMe } from '../../lib/auth'
import {
  MEETING_KINDS, NOTE_MAX, stageName, useApplications, useEvents, useFileUrl, useInterviews, useRecruit,
  type AppEvent, type Application, type ApplicationPatch, type Extra, type Interview, type MeetingKind,
} from '../../data/recruitment'
import {
  MIN_AGE, PATH, STATUSES, STATUSES_PENDING, ageOn, completeness, findDupes, nextStage, pathSoFar,
  type Dupe, type DupeField, type Stage,
} from '../../domain/applicants'
import { useHire, useShifts } from '../../data/people'
import { initials } from '../../domain/people'
import { longDate, todayYmd } from '../../domain/dates'
import { phoneCountry, spansFrom, splitName } from '../../domain/personfile'
import { ask, type AskField } from '../../components/Ask'
import { toast } from '../../components/Toast'
import { PageSkeleton } from '../../components/Skeleton'
import { Recording } from '../../components/Recording'
import { DSection, KV, Masked } from '../../components/FileParts'
import {
  CountryValue, DetailsCard, PersonFile, PFAction, PFCols, PFHeader, PFMore, PFPanel, PFTabs, PhoneValue, StatusDrop, TimeInStatus,
  type PFTab, type StatusGroup,
} from '../../components/PersonFile'
import '../../styles/recruit.css'
import '../../styles/applicant.css'

/* HR › Recruitment › one applicant's file, in the person file layout every file about a person
   shares: the name with its record number, one pick for stage and status, Details and Time in
   status down the left, and the tabs every file has (History, Notes, Docs, Money, Calendar), then
   the applicant's own (the application, the scorecards, recordings, look-alikes, extra notes).
   Status lists and the interview script are placeholders until Black Oasis sends the final ones. */

type Tab = 'history' | 'notes' | 'docs' | 'money' | 'calendar' | 'details' | 'scorecard' | 'dupes' | 'extra'
const BLACK_OASIS = 'Waiting on Black Oasis'
const STAGE_COLOR: Partial<Record<Stage, string>> = { employed: 'var(--ok)', rejected: 'var(--bad)' }

export function ApplicantCard() {
  const { id = '' } = useParams()
  return <Card key={id} id={id} />           // a fresh card (first tab, top of the page) for each applicant
}

function Card({ id }: { id: string }) {
  const apps = useApplications()
  const a = apps.data?.find(x => x.id === id)
  const ready = !!a && !a.id.startsWith('tmp-')
  const ivs = useInterviews(ready ? id : null)
  const events = useEvents(ready ? id : null)
  const [tab, setTab] = useState<Tab>('history')

  if (!apps.data) return <PageSkeleton />
  if (!a) return (
    <div className="page applicant">
      <Link className="backlink" to="/hr/recruitment">← Back to Recruitment</Link>
      <p className="bempty">This application is not here any more. It may have been deleted.</p>
    </div>
  )
  return <File a={a} all={apps.data} meetings={ivs.data?.interviews ?? []} meetingsLoading={ivs.isLoading} events={events.data ?? []} eventsLoading={events.isLoading} tab={tab} setTab={setTab} />
}

function File({ a, all, meetings, meetingsLoading, events, eventsLoading, tab, setTab }: {
  a: Application; all: Application[]; meetings: Interview[]; meetingsLoading: boolean; events: AppEvent[]; eventsLoading: boolean; tab: Tab; setTab: (t: Tab) => void
}) {
  const r = useRecruit()
  const me = useMe()
  const nav = useNavigate()
  const mv = useMoves(a)
  const dupes = findDupes(a, all)
  const firstScored = meetings.some(m => m.kind === 'first' && Object.keys(m.ratings).length > 0)
  const complete = completeness(a, firstScored)
  const notes = events.filter(e => e.kind === 'note').length
  const docs = [a.resume_path, a.photo_path, a.recording_path].filter(Boolean).length + meetings.filter(m => m.recording_path).length
  const upcoming = meetings.filter(m => m.held_on >= todayYmd()).length
  const staff = a.person_id ? me.everyone.find(p => p.id === a.person_id) : null

  const groups: StatusGroup[] = [...PATH, { id: 'rejected' as Stage, name: 'Rejected' }].map(s => ({
    id: s.id, name: s.name, color: STAGE_COLOR[s.id],
    /* a status from an older list still shows on the card it is on */
    statuses: (s.id === a.stage && a.status && !STATUSES[s.id].includes(a.status) ? [a.status, ...STATUSES[s.id]] : STATUSES[s.id]).map(x => ({ id: x, name: x })),
  }))
  function pick(stage: string, status: string | null) {
    if (stage === a.stage) { if (status) r.setStatus(a, status).then(() => toast('Status saved')).catch(e => toast(e.message)); return }
    if (stage === 'employed') { mv.hireThem(); return }
    r.moveStage(a, stage as Stage, status ?? undefined).then(() => toast(`${a.name} moved to ${stageName(stage)}`)).catch(e => toast(e.message))
  }

  /* how long they have sat in each status: from the day they applied, through every move and status change */
  const spans = useMemo(() => {
    const changes = events.filter(e => (e.kind === 'stage' || (e.kind === 'system' && e.status)) && e.status)
      .map(e => ({ label: e.status, tone: e.to_stage === 'rejected' ? 'bad' : e.to_stage === 'employed' ? 'ok' : undefined, at: e.created_at }))
    const s = spansFrom({ label: STATUSES.new[0], at: a.created_at }, changes)
    if (s.length && a.status) s[0] = { ...s[0], label: a.status, tone: a.stage === 'rejected' ? 'bad' : a.stage === 'employed' ? 'ok' : undefined }
    return s
  }, [events, a.created_at, a.status, a.stage])

  const tabs: PFTab<Tab>[] = [
    { id: 'history', name: 'History', icon: 'history', count: events.length - notes },
    { id: 'notes', name: 'Notes', icon: 'notes', count: notes },
    { id: 'docs', name: 'Docs', icon: 'docs', count: docs },
    { id: 'money', name: 'Money', icon: 'money' },
    { id: 'calendar', name: 'Calendar', icon: 'calendar', count: upcoming },
    { id: 'details', name: 'Application', icon: 'details', extra: true },
    { id: 'scorecard', name: 'Scorecard', icon: 'star', count: meetings.length, extra: true },
    { id: 'extra', name: 'Extra notes', icon: 'notes', extra: true },
    ...(dupes.length ? [{ id: 'dupes' as Tab, name: 'Dupes', icon: 'copy' as const, count: dupes.length, bad: true, extra: true }] : []),
  ]

  const src = splitSource(a.source)
  const { first, last } = splitName(a.name)
  const dupOn = (f: DupeField) => dupes.some(d => d.on.includes(f)) ? <span className="dupchip">Duplicate</span> : null
  const referrer = a.referred_by ? me.everyone.find(p => p.id === a.referred_by)?.name : null
  const age = ageOn(a.dob)
  const pct = complete.done / complete.of

  return (
    <PersonFile className="applicant">
      <PFHeader back="Recruitment" onBack={() => nav('/hr/recruitment')} name={a.name} recordNo={recordNo(a.record_no)}
        avatar={<Photo a={a} />}
        sub={<>
          {a.name_ar && <span className="har" dir="rtl" lang="ar">{a.name_ar}</span>}
          <span>{a.position} · applied {longDate(a.created_at.slice(0, 10))}</span>
          <span className="pfchip quiet" title={complete.items.map(i => `${i.done ? '✓' : '○'} ${i.name}`).join('\n')} style={{ ['--p' as string]: pct }}>File {complete.done}/{complete.of}</span>
          {dupes.length > 0 && <button className="dupebadge" onClick={() => setTab('dupes')}>⚠ {dupes.length} possible duplicate{dupes.length > 1 ? 's' : ''}</button>}
          {staff && <span className="hstaff">On the staff as <b>{staff.name}</b> <button className="linkbtn" onClick={() => nav(`/hr/people/${staff.id}`)}>Open</button></span>}
        </>}
        actions={<>
          <ScheduleButton a={a} onDone={() => setTab('calendar')} />
          {a.email && <PFAction icon="mail" href={`mailto:${a.email}`} title={`Opens your mail app to ${a.email}`}>Email</PFAction>}
          {a.stage === 'rejected'
            ? <PFAction icon="history" onClick={mv.reopen}>Reopen</PFAction>
            : mv.next && <PFAction icon="check" tone="ok" onClick={mv.approve}>{mv.next === 'employed' ? 'Hire' : 'Approve'}</PFAction>}
          {a.stage !== 'rejected' && a.stage !== 'employed' && <PFAction icon="back" tone="bad" onClick={mv.reject}>Reject</PFAction>}
          <PFMore items={[{ label: 'Delete this application', tone: 'bad', onClick: mv.remove }]} />
        </>} />

      <PFCols side={<>
        <StatusDrop groups={groups} stage={a.stage} status={a.status || null} onPick={pick} disabled={a.id.startsWith('tmp-')}
          note={STATUSES_PENDING ? `Placeholder statuses: ${BLACK_OASIS} for the final list` : undefined} />
        <DetailsCard sections={[
          { title: 'Contact', icon: 'person', onEdit: () => editContact(r, me.people, a), fields: [
            { label: 'First name', value: first }, { label: 'Last name', value: last },
            { label: 'Email', value: a.email ? <><Masked value={a.email} />{dupOn('email')}</> : null },
            { label: 'Phone', value: a.phone ? <><PhoneValue phone={a.phone} />{dupOn('phone')}</> : null },
            { label: 'Phone country', value: phoneCountry(a.phone) ? <CountryValue phone={a.phone} /> : null, hint: 'From the phone code, not nationality' },
            { label: 'Source', value: src.source },
            { label: 'Heard about us via', value: a.heard_via || src.via, wide: true },
            { label: 'Referred by', value: referrer }, { label: 'LinkedIn', value: a.linkedin ? <Masked value={a.linkedin} /> : null },
            { label: 'First time applying', value: ynText(a.first_time) },
            { label: 'Worked here before', value: a.worked_before === null ? null : `${ynText(a.worked_before)}${a.worked_before && a.worked_period ? ` · ${a.worked_period}` : ''}` },
          ] },
          { title: 'Profile', icon: 'case', onEdit: () => editPersonal(r, a), fields: [
            { label: 'Applying for', value: a.position }, { label: 'Added', value: <span className="mono">{when(a.created_at)}</span> },
            { label: 'Arabic name', value: a.name_ar ? <span dir="rtl" lang="ar">{a.name_ar}</span> : null, wide: true },
            { label: 'National ID', value: a.national_id ? <><Masked value={a.national_id} />{dupOn('national_id')}</> : null },
            { label: 'Date of birth', value: a.dob ? <>{a.dob.split('-').reverse().join('/')} <span className={`agechip${age !== null && age < MIN_AGE ? ' bad' : ''}`}>{age}</span></> : null },
            { label: 'Gender', value: a.gender }, { label: 'Nationality', value: a.nationality },
            { label: 'Citizenship', value: a.citizenship }, { label: 'Religion', value: a.religion },
            { label: 'Marital status', value: a.marital_status }, { label: 'Country', value: a.country },
            { label: 'Address', value: a.address ? <Masked value={a.address} /> : null, wide: true },
          ] },
        ]} />
        <TimeInStatus spans={spans} />
      </>}>
        <PFTabs tabs={tabs} tab={tab} onTab={setTab} />
        {tab === 'history' && <PFPanel title="History" icon="history"><Notes a={a} events={events} loading={eventsLoading} only="system" /></PFPanel>}
        {tab === 'notes' && <PFPanel title="Notes" icon="notes"><Notes a={a} events={events} loading={eventsLoading} only="notes" /></PFPanel>}
        {tab === 'docs' && <>
          <PFPanel title="Files" icon="docs"><Attachments a={a} /></PFPanel>
          <PFPanel title="Recordings" icon="mic"><Media a={a} meetings={meetings} loading={meetingsLoading} /></PFPanel>
        </>}
        {tab === 'money' && (
          <PFPanel title="Money" icon="money">
            <p className="bempty">Nothing yet. Pay offered and any advances show here once they are hired.</p>
          </PFPanel>
        )}
        {tab === 'calendar' && <PFPanel title="Calendar" icon="calendar" actions={<ScheduleButton a={a} onDone={() => setTab('calendar')} />}><Meetings meetings={meetings} loading={meetingsLoading} onOpen={() => setTab('scorecard')} /></PFPanel>}
        {tab === 'details' && <PFPanel title="Application" icon="details"><Details a={a} /></PFPanel>}
        {tab === 'dupes' && <PFPanel title="Possible duplicates" icon="copy"><Dupes dupes={dupes} /></PFPanel>}
        {tab === 'scorecard' && <PFPanel title="Scorecard" icon="star"><Scorecards a={a} meetings={meetings} loading={meetingsLoading} /></PFPanel>}
        {tab === 'extra' && <PFPanel title="Extra notes" icon="notes"><ExtraNotes a={a} meetings={meetings} dupes={dupes.length} /></PFPanel>}
      </PFCols>
    </PersonFile>
  )
}

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
/** the record number as it is shown: five digits at least */
const recordNo = (n: number | null | undefined) => (n ? String(n).padStart(5, '0') : null)
/** the website form writes "Website (LinkedIn)": the channel is the source, the bracket is how they heard */
function splitSource(s: string) {
  const m = /^(.*?)\s*\((.+)\)\s*$/.exec(s ?? '')
  return m ? { source: m[1], via: m[2] } : { source: s, via: '' }
}

/* ------------------------------------------------------------------ the photo by the name */
function Photo({ a }: { a: Application }) {
  const r = useRecruit()
  const photo = useFileUrl(a.photo_path)
  const pick = useRef<HTMLInputElement>(null)
  async function replace(f: File | undefined) {
    if (!f) return
    try { await r.uploadFile(a, 'photo', f); toast('Photo saved') } catch (e) { toast((e as Error).message) }
    finally { if (pick.current) pick.current.value = '' }
  }
  return (
    <>
      <input ref={pick} type="file" accept="image/*" hidden onChange={e => replace(e.target.files?.[0])} />
      <button className="pfavatar" onClick={() => pick.current?.click()} title={a.photo_path ? 'Replace photo' : 'Add photo'} aria-label={a.photo_path ? 'Replace photo' : 'Add photo'}>
        {photo.data ? <img src={photo.data} alt="" /> : initials(a.name)}
      </button>
    </>
  )
}

/* ------------------------------------------------------------------ moving them along */
function useMoves(a: Application) {
  const r = useRecruit()
  const me = useMe()
  const hire = useHire()
  const shifts = useShifts().data ?? []
  const nav = useNavigate()
  const next = nextStage(a.stage)

  async function approve() {
    if (!next) return
    if (next === 'employed') return hireThem()
    const v = await ask({
      title: `Approve ${a.name}`, ok: `Move to ${stageName(next)}`,
      intro: STATUSES_PENDING ? `Moves them to ${stageName(next)}. The status list is a placeholder until Black Oasis sends the final one.` : `Moves them to ${stageName(next)}.`,
      fields: [statusField(next), { name: 'note', label: 'Note', type: 'textarea' }],
    })
    if (v) r.moveStage(a, next, v.status, v.note).then(() => toast(`${a.name} moved to ${stageName(next)}`)).catch(e => toast(e.message))
  }
  async function hireThem() {
    const v = await ask({
      title: `Hire ${a.name}`, ok: 'Add to staff',
      intro: 'They join the directory and the floor as Employed. Set up their app login from their card afterwards.',
      fields: [
        { name: 'start', label: 'Start date', type: 'date', value: a.start_date ?? todayYmd(), required: true },
        { name: 'title', label: 'Job title', value: a.position, required: true },
        { name: 'shift', label: 'Shift', type: 'select', value: a.shift_id ?? undefined, options: shifts.map(s => ({ value: s.id, label: `${s.name} - ${s.start_time} to ${s.end_time}` })) },
        { name: 'manager', label: 'Reports to', type: 'select', options: [{ value: '', label: 'Nobody yet' }, ...me.people.map(p => ({ value: p.id, label: p.name }))] },
      ],
    })
    if (!v) return
    try {
      const pid = await hire({ name: a.name, title: v.title.trim(), email: a.email, phone: a.phone, start_date: v.start, shift_id: v.shift || shifts[0]?.id || 'a', manager_id: v.manager || null })
      await r.updateApplication(a.id, { person_id: pid, start_date: v.start, shift_id: v.shift || null })
      await r.moveStage(a, 'employed', 'Hired', `Added to staff, starting ${v.start}`)
      toast(`${a.name} is on the staff`)
    } catch (e) { toast((e as Error).message) }
  }
  async function reject() {
    const v = await ask({
      title: `Reject ${a.name}?`, ok: 'Reject',
      fields: [statusField('rejected', 'Reason'), { name: 'note', label: 'Note', type: 'textarea', placeholder: 'Why, in a line, for whoever reads the file next' }],
    })
    if (v) r.moveStage(a, 'rejected', v.status, v.note).then(() => toast(`${a.name} rejected`)).catch(e => toast(e.message))
  }
  async function reopen() {
    const v = await ask({
      title: `Reopen ${a.name}`, ok: 'Reopen',
      fields: [{ name: 'stage', label: 'Back to', type: 'select', options: PATH.filter(s => s.id !== 'employed').map(s => ({ value: s.id, label: s.name })) },
        { name: 'note', label: 'Note', type: 'textarea' }],
    })
    if (v) r.moveStage(a, v.stage as Stage, undefined, v.note).then(() => toast(`${a.name} reopened`)).catch(e => toast(e.message))
  }
  async function remove() {
    const v = await ask({ title: `Delete ${a.name}?`, intro: 'The application, its history, meetings, files and recordings all go. This cannot be undone.', ok: 'Delete', fields: [] })
    if (!v) return
    nav('/hr/recruitment')
    r.removeApplication(a).then(() => toast(`${a.name} deleted`)).catch(e => toast(e.message))
  }
  return { next, approve, hireThem, reject, reopen, remove }
}

const statusField = (s: Stage, label = 'Status'): AskField => ({
  name: 'status', label: STATUSES_PENDING ? `${label} (placeholder list)` : label, type: 'select', required: true, options: STATUSES[s].map(x => ({ value: x, label: x })),
})

/* ------------------------------------------------------------------ editing the Details card */
const YN = [{ value: '', label: '-' }, { value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]
const yn = (b: boolean | null) => (b === null ? '' : b ? 'yes' : 'no')
const fromYn = (s: string) => (s === '' ? null : s === 'yes')
const ynText = (b: boolean | null) => (b === null ? null : b ? 'Yes' : 'No')
const opts = (xs: string[]) => [{ value: '', label: '-' }, ...xs.map(x => ({ value: x, label: x }))]
type Recruit = ReturnType<typeof useRecruit>

async function editPersonal(r: Recruit, a: Application) {
  const v = await ask({
    title: 'Profile', ok: 'Save',
    fields: [
      { name: 'name', label: 'Full name (English)', value: a.name, required: true },
      { name: 'name_ar', label: 'Full name (Arabic)', value: a.name_ar },
      { name: 'position', label: 'Applying for', value: a.position },
      { name: 'national_id', label: 'National ID', value: a.national_id ?? '' },
      { name: 'gender', label: 'Gender', type: 'select', value: a.gender, options: opts(['Female', 'Male']), pair: true },
      { name: 'dob', label: 'Date of birth', type: 'date', value: a.dob ?? '', pair: true },
      { name: 'nationality', label: 'Nationality', value: a.nationality, pair: true },
      { name: 'citizenship', label: 'Citizenship', value: a.citizenship, pair: true },
      { name: 'religion', label: 'Religion', value: a.religion, pair: true },
      { name: 'marital_status', label: 'Marital status', type: 'select', value: a.marital_status, options: opts(['Single', 'Engaged', 'Married', 'Divorced', 'Widowed']), pair: true },
      { name: 'country', label: 'Country', value: a.country },
      { name: 'address', label: 'Address', value: a.address },
    ],
  })
  if (!v) return
  save(r, a, { ...v, national_id: v.national_id || null, dob: v.dob || null })
}

async function editContact(r: Recruit, people: { id: string; name: string }[], a: Application) {
  const src = splitSource(a.source)
  const v = await ask({
    title: 'Contact', ok: 'Save',
    fields: [
      { name: 'phone', label: 'Phone', value: a.phone ?? '', placeholder: '+962 7…', pair: true },
      { name: 'email', label: 'Email', type: 'email', value: a.email ?? '', pair: true },
      { name: 'source', label: 'Source', value: a.heard_via ? a.source : src.source, placeholder: 'Work with us form, walk-in…', pair: true },
      { name: 'heard_via', label: 'Heard about us via', value: a.heard_via || src.via, placeholder: 'LinkedIn, a friend…', pair: true },
      { name: 'linkedin', label: 'LinkedIn', value: a.linkedin, placeholder: 'linkedin.com/in/…' },
      { name: 'referred_by', label: 'Referred by', type: 'select', value: a.referred_by ?? '', options: [{ value: '', label: 'Nobody' }, ...people.map(p => ({ value: p.id, label: p.name }))] },
      { name: 'first_time', label: 'First time applying', type: 'select', value: yn(a.first_time), options: YN, pair: true },
      { name: 'worked_before', label: 'Worked here before', type: 'select', value: yn(a.worked_before), options: YN, pair: true },
      { name: 'worked_period', label: 'If so, when', value: a.worked_period },
    ],
  })
  if (!v) return
  save(r, a, {
    phone: v.phone || null, email: v.email || null, linkedin: v.linkedin, source: v.source, heard_via: v.heard_via, referred_by: v.referred_by || null,
    first_time: fromYn(v.first_time), worked_before: fromYn(v.worked_before), worked_period: v.worked_period,
  })
}

function save(r: Recruit, a: Application, patch: ApplicationPatch) {
  r.updateApplication(a.id, patch).then(() => toast('Saved')).catch(e => toast(e.message))
}

/* ------------------------------------------------------------------ Calendar */
function Meetings({ meetings, loading, onOpen }: { meetings: Interview[]; loading: boolean; onOpen: () => void }) {
  const me = useMe()
  if (loading) return <div className="sk sk-card" />
  if (!meetings.length) return <p className="bempty">No meetings yet. Schedule the first interview from here.</p>
  const today = todayYmd()
  const list = [...meetings].sort((x, y) => `${y.held_on}${y.starts_at ?? ''}`.localeCompare(`${x.held_on}${x.starts_at ?? ''}`))
  return (
    <ul className="pflist">
      {list.map(m => (
        <li key={m.id}>
          <span className="pfwhen">{longDate(m.held_on)}{m.starts_at ? ` · ${m.starts_at.slice(0, 5)}` : ''}</span>
          <div className="pfwhat">{kindName(m.kind)}{m.mode === 'group' ? ' · group' : ''}{m.outcome ? ` · ${m.outcome}` : m.held_on >= today ? ' · coming up' : ''}
            <small>{m.interviewer ? me.everyone.find(p => p.id === m.interviewer)?.name ?? 'Someone' : 'No interviewer set'}</small></div>
          <button className="btn mini ghost" onClick={onOpen}>Scorecard</button>
        </li>
      ))}
    </ul>
  )
}

/* ------------------------------------------------------------------ above the tabs */
function ScheduleButton({ a, onDone }: { a: Application; onDone: () => void }) {
  const r = useRecruit()
  async function go() {
    const v = await ask({
      title: `Schedule a meeting with ${a.name}`, ok: 'Schedule',
      fields: [
        { name: 'kind', label: 'Type', type: 'select', options: MEETING_KINDS.map(k => ({ value: k.id, label: k.name })) },
        { name: 'day', label: 'Date', type: 'date', value: todayYmd(), required: true },
        { name: 'from', label: 'From', type: 'time', value: '17:45', pair: true },
        { name: 'to', label: 'To', type: 'time', value: '17:55', pair: true },
        { name: 'mode', label: 'Mode', type: 'select', options: [{ value: 'individual', label: 'Individual' }, { value: 'group', label: 'Group' }] },
      ],
      validate: v => (v.from && v.to && v.to <= v.from ? 'The meeting has to end after it starts.' : ''),
    })
    if (!v) return
    try {
      await r.scheduleMeeting(a, { held_on: v.day, starts_at: v.from || null, ends_at: v.to || null, kind: v.kind as MeetingKind, mode: v.mode as 'individual' | 'group' })
      toast('Meeting scheduled'); onDone()
    } catch (e) { toast((e as Error).message) }
  }
  return <PFAction icon="calendar" onClick={go} disabled={a.id.startsWith('tmp-')}>Schedule meeting</PFAction>
}

/* ------------------------------------------------------------------ Attachments */
function Attachments({ a }: { a: Application }) {
  return (
    <div className="attgrid">
      <FileBox a={a} kind="resume" />
      <FileBox a={a} kind="photo" />
    </div>
  )
}

function AttHead({ icon, title, sub }: { icon: 'mic' | 'pdf' | 'img'; title: string; sub: string }) {
  const paths = {
    mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></>,
    pdf: <><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5" /></>,
    img: <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.8" /><path d="m4 18 6-5 4 3 3-2 3 3" /></>,
  }
  return (
    <div className="atthead">
      <svg viewBox="0 0 24 24" aria-hidden="true" className={`atticon ${icon}`}>{paths[icon]}</svg>
      <div><b>{title}</b><small className="muted">{sub}</small></div>
    </div>
  )
}

function FileBox({ a, kind }: { a: Application; kind: 'resume' | 'photo' }) {
  const r = useRecruit()
  const path = kind === 'resume' ? a.resume_path : a.photo_path
  const url = useFileUrl(path)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const accept = kind === 'resume' ? 'application/pdf' : 'image/*'

  async function take(f: File | undefined) {
    if (!f || busy) return
    setBusy(true)
    try { await r.uploadFile(a, kind, f); toast(kind === 'resume' ? 'Resume saved' : 'Photo saved') }
    catch (e) { toast((e as Error).message) }
    finally { setBusy(false); if (input.current) input.current.value = '' }
  }
  async function remove() {
    const v = await ask({ title: `Remove the ${kind}?`, intro: 'It is deleted for good.', ok: 'Remove', fields: [] })
    if (v) r.removeFile(a, kind).catch(e => toast(e.message))
  }
  return (
    <div className="att">
      <AttHead icon={kind === 'resume' ? 'pdf' : 'img'} title={kind === 'resume' ? 'Resume' : 'Personal picture'} sub={kind === 'resume' ? 'PDF, shown inline' : 'Shown on the card'} />
      <input ref={input} type="file" accept={accept} hidden onChange={e => take(e.target.files?.[0])} />
      {busy ? <div className="rec uploading" role="status"><div className="recbar"><i /></div><span>Saving…</span></div>
        : !path ? (
          <div className={`rec drop${drag ? ' over' : ''}`} onDragOver={e => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
            onDrop={e => { e.preventDefault(); setDrag(false); take(e.dataTransfer.files[0]) }}>
            <b>{kind === 'resume' ? 'No resume yet' : 'No picture yet'}</b>
            <small className="muted">Drop {kind === 'resume' ? 'a PDF' : 'an image'} here, up to 20 MB.</small>
            <div className="recacts"><button className="btn mini ghost" onClick={() => input.current?.click()}>Choose a file</button></div>
          </div>
        ) : (
          <>
            <div className={`preview ${kind}`}>
              {!url.data ? <div className="sk sk-card" />
                : kind === 'resume' ? <iframe src={url.data} title={`${a.name}'s resume`} /> : <img src={url.data} alt={a.name} />}
            </div>
            <div className="recmeta">
              <small className="muted">{kind === 'resume' ? a.resume_name : ''}</small>
              <span style={{ flex: 1 }} />
              {url.data && <a className="btn mini ghost" href={url.data} target="_blank" rel="noreferrer">Open</a>}
              <button className="btn mini ghost" onClick={() => input.current?.click()}>Replace</button>
              <button className="btn mini danger" onClick={remove}>Remove</button>
            </div>
          </>
        )}
    </div>
  )
}

/* ------------------------------------------------------------------ Details */
function Details({ a }: { a: Application }) {
  const r = useRecruit()
  const me = useMe()
  const shifts = useShifts().data ?? []
  const shift = shifts.find(s => s.id === a.shift_id)
  const referrer = a.referred_by ? me.everyone.find(p => p.id === a.referred_by)?.name : null
  const positions = [...new Set([a.position, ...me.people.map(p => p.title).filter((t): t is string => !!t && !['CEO', 'COO'].includes(t))])].sort()

  const editStatus = async () => {
    const v = await ask({
      title: 'Application status', ok: 'Save',
      fields: [
        { name: 'position', label: 'Job title', type: 'select', value: a.position, options: positions.map(p => ({ value: p, label: p })) },
        { name: 'shift', label: 'Assigned shift', type: 'select', value: a.shift_id ?? '', options: [{ value: '', label: 'Not yet' }, ...shifts.map(s => ({ value: s.id, label: `${s.name} - ${s.start_time} to ${s.end_time}` }))] },
        { name: 'start', label: 'Start date', type: 'date', value: a.start_date ?? '' },
      ],
    })
    if (v) save(r, a, { position: v.position, shift_id: v.shift || null, start_date: v.start || null })
  }
  const editMore = async () => {
    const v = await ask({
      title: 'Additional information', ok: 'Save',
      fields: [
        { name: 'worked_before', label: 'Worked here before', type: 'select', value: yn(a.worked_before), options: YN, pair: true },
        { name: 'first_time', label: 'First time applying', type: 'select', value: yn(a.first_time), options: YN, pair: true },
        { name: 'has_license', label: 'Has a driving licence', type: 'select', value: yn(a.has_license), options: YN },
      ],
    })
    if (v) save(r, a, { worked_before: fromYn(v.worked_before), first_time: fromYn(v.first_time), has_license: fromYn(v.has_license) })
  }
  const editEdu = async () => {
    const v = await ask({
      title: 'Education', ok: 'Save',
      fields: [
        { name: 'graduate', label: 'Graduate?', type: 'select', value: yn(a.graduate), options: YN },
        { name: 'university', label: 'University', value: a.university, pair: true },
        { name: 'major', label: 'Major', value: a.major, pair: true },
      ],
    })
    if (v) save(r, a, { graduate: fromYn(v.graduate), university: v.university, major: v.major })
  }
  const dmy = (s: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '-')
  return (
    <div className="details">
      <DSection title="Application status" onEdit={editStatus}>
        <KV k="Job title" v={a.position} />
        <KV k="Stage" v={stageName(a.stage)} />
        <KV k="Status" v={a.status || '-'} />
        <KV k="Assigned shift" v={shift ? `${shift.name} · ${shift.start_time}-${shift.end_time}` : '-'} />
        <KV k="Start date" v={dmy(a.start_date)} />
      </DSection>
      <DSection title="Additional information" onEdit={editMore}>
        <KV k="Application created" v={dmy(a.created_at)} />
        <KV k="Last updated" v={dmy(a.updated_at)} />
        <KV k="Heard about" v={<>{a.source || '-'}{referrer && <span className="refchip">Referred: {referrer}</span>}</>} />
        <KV k="Worked before" v={ynText(a.worked_before)} />
        <KV k="First time applying" v={ynText(a.first_time)} />
        <KV k="Has licence" v={ynText(a.has_license)} />
      </DSection>
      <DSection title="Education" onEdit={editEdu}>
        <KV k="Graduate?" v={ynText(a.graduate)} />
        {a.university && <KV k="University" v={a.university} />}
        {a.major && <KV k="Major" v={a.major} />}
      </DSection>
    </div>
  )
}

/* ------------------------------------------------------------------ Media */
function Media({ a, meetings, loading }: { a: Application; meetings: Interview[]; loading: boolean }) {
  const r = useRecruit()
  return (
    <div className="media">
      <div className="mitem">
        <h3>Application recording <small className="muted">the voice note they applied with</small></h3>
        <Recording file={a} empty="No recording yet" onUpload={f => r.uploadAppRecording(a, f)} onRemove={() => r.removeAppRecording(a)} />
      </div>
      {loading ? <div className="sk sk-card" /> : meetings.map(m => (
        <div key={m.id} className="mitem">
          <h3>{kindName(m.kind)} <small className="muted">{longDate(m.held_on)}{m.starts_at ? ` · ${m.starts_at.slice(0, 5)}` : ''}</small></h3>
          <Recording file={m} empty="Add the meeting recording" onUpload={f => r.uploadRecording(m, f)} onRemove={() => r.removeRecording(m)} />
        </div>
      ))}
      {!loading && !meetings.length && <p className="bempty">Meeting recordings appear here once a meeting is scheduled.</p>}
    </div>
  )
}
const kindName = (k: MeetingKind) => MEETING_KINDS.find(x => x.id === k)?.name ?? 'Meeting'

/* ------------------------------------------------------------------ Dupes */
const FIELD_NAME: Record<DupeField, string> = { email: 'email', phone: 'phone', national_id: 'national ID' }
function Dupes({ dupes }: { dupes: Dupe<Application>[] }) {
  const nav = useNavigate()
  if (!dupes.length) return <p className="bempty">No other application shares this email, phone or national ID.</p>
  return (
    <div className="dupes">
      <h3>Potential duplicate entries <small className="muted">matched on email, phone or national ID</small></h3>
      {dupes.map(({ app: d, on }) => (
        <article key={d.id} className="dupecard">
          <header>
            <div><b>{d.position}</b><small className="muted">{new Date(d.created_at).toLocaleString()}</small></div>
            <button className="btn mini ghost" onClick={() => nav(`/hr/recruitment/${d.id}`)}>View application</button>
          </header>
          <dl>
            <KV k="Name" v={d.name} />
            <div className={`kv${on.includes('email') ? ' hit' : ''}`}><dt>Email</dt><dd><Masked value={d.email} /></dd></div>
            <div className={`kv${on.includes('phone') ? ' hit' : ''}`}><dt>Phone</dt><dd><Masked value={d.phone} /></dd></div>
            <div className={`kv${on.includes('national_id') ? ' hit' : ''}`}><dt>National ID</dt><dd><Masked value={d.national_id} /></dd></div>
            <KV k="Stage" v={stageName(d.stage)} />
            <KV k="Status" v={d.status || '-'} />
          </dl>
          <small className="dupeon">Same {on.map(f => FIELD_NAME[f]).join(', ')}</small>
        </article>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ Notes: the history */
type Filter = 'all' | 'notes' | 'system'
function Notes({ a, events, loading, only }: { a: Application; events: AppEvent[]; loading: boolean; only?: 'notes' | 'system' }) {
  const r = useRecruit()
  const me = useMe()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>(only ?? 'all')
  const [closed, setClosed] = useState<Set<string>>(new Set())
  const who = (id: string | null) => (id ? me.everyone.find(p => p.id === id)?.name ?? 'Someone' : 'System')

  const path = pathSoFar(events)
  const notes = events.filter(e => e.kind === 'note').length
  const outcomes = events.filter(e => e.kind === 'stage').length
  /* from the first thing that happened to the latest */
  const first = events.length ? events[events.length - 1].created_at : a.created_at
  const last = events.length ? events[0].created_at : a.created_at
  const span = Math.max(0, Math.round((new Date(last).getTime() - new Date(first).getTime()) / 864e5))

  const needle = q.trim().toLowerCase()
  const shown = events.filter(e => (filter === 'all' || (filter === 'notes' ? e.kind === 'note' : e.kind !== 'note'))
    && (!needle || [e.text, e.status, e.from_stage && stageName(e.from_stage), e.to_stage && stageName(e.to_stage), who(e.created_by)].join(' ').toLowerCase().includes(needle)))
  const days = useMemo(() => {
    const m = new Map<string, AppEvent[]>()
    for (const e of shown) { const d = localDay(e.created_at); m.set(d, [...(m.get(d) ?? []), e]) }
    return [...m]
  }, [shown])
  const allClosed = days.length > 0 && days.every(([d]) => closed.has(d))

  return (
    <div className="notes">
      {only !== 'notes' && <div className="pathsofar">
        <small>Path so far</small>
        <div>{path.map((s, i) => <span key={i} className="pathstep">{i > 0 && <i aria-hidden="true">→</i>}<span className={`spill st-${s}`}>{stageName(s)}</span></span>)}
          {a.stage === 'rejected' && path[path.length - 1] !== 'rejected' && <span className="pathstep"><i aria-hidden="true">→</i><span className="spill st-rejected">Rejected</span></span>}</div>
      </div>}
      {only !== 'system' && <NoteBox onSave={t => r.addNote(a.id, t)} />}

      <div className="tlhead">
        <h3>Timeline</h3>
        <span className="tlstat"><b>{outcomes}</b> outcomes</span><span className="tlstat"><b>{notes}</b> notes</span><span className="tlstat"><b>{span}d</b> span</span>
        <span style={{ flex: 1 }} />
        <button className="btn mini ghost" onClick={() => setClosed(allClosed ? new Set() : new Set(days.map(([d]) => d)))}>{allClosed ? 'Expand all' : 'Collapse all'}</button>
      </div>
      <div className="tlbar">
        <input className="input" type="search" placeholder="Search notes, stages, people…" aria-label="Search the timeline" value={q} onChange={e => setQ(e.target.value)} />
        {!only && <div className="segtabs mini" role="tablist" aria-label="Show">
          {([['all', 'All', events.length], ['notes', 'Notes', notes], ['system', 'System', events.length - notes]] as const).map(([id, name, n]) => (
            <button key={id} role="tab" aria-selected={filter === id} className={filter === id ? 'on' : ''} onClick={() => setFilter(id)}>{name} <span className="segn">{n}</span></button>
          ))}
        </div>}
      </div>

      {loading ? <div className="sk sk-card" /> : !days.length ? <p className="bempty">{events.length ? 'Nothing matches.' : 'Nothing has happened yet. Notes and stage changes show up here.'}</p> : (
        <ol className="timeline">
          {days.map(([day, list]) => {
            const open = !closed.has(day)
            const stages = list.filter(e => e.kind === 'stage').length
            return (
              <li key={day} className="tday">
                <button className="tdayhead" aria-expanded={open} onClick={() => setClosed(s => { const n = new Set(s); if (n.has(day)) n.delete(day); else n.add(day); return n })}>
                  <span className="chev" aria-hidden="true">{open ? '▾' : '▸'}</span>
                  <b>{dayTitle(day)}</b><small className="muted">{agoDays(day)}</small><span className="tline" />
                  <span className={`tcount${stages ? ' ms' : ''}`}>{list.length} event{list.length > 1 ? 's' : ''}{stages ? ` · ${stages} milestone${stages > 1 ? 's' : ''}` : ''}</span>
                </button>
                {open && <ul className="tevents">{list.map(e => <TEvent key={e.id} e={e} who={who(e.created_by)} />)}</ul>}
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}

function TEvent({ e, who }: { e: AppEvent; who: string }) {
  const time = new Date(e.created_at).toLocaleString()
  if (e.kind === 'stage') return (
    <li className={`tev stage st-${e.to_stage}`}>
      <span className="tdot" aria-hidden="true">⇢</span>
      <div className="tbody">
        <small className="tkind">{e.to_stage === 'rejected' ? 'Rejected' : 'Stage advanced'}</small>
        <div className="tmove">
          <span><small>From</small><s>{e.from_stage ? stageName(e.from_stage) : '-'}</s></span>
          <i aria-hidden="true">→</i>
          <span><small>To</small><b>{e.to_stage ? stageName(e.to_stage) : '-'}</b></span>
          {e.status && <span className={`spill st-${e.to_stage}`}>{e.status}</span>}
        </div>
        {e.text && <div className="tnote"><div className="tby"><b>{who}</b><small>stage note</small><span style={{ flex: 1 }} /><small className="ttime">{time}</small></div><p>{e.text}</p></div>}
        {!e.text && <small className="ttime">{who} · {time}</small>}
      </div>
    </li>
  )
  if (e.kind === 'note') return (
    <li className="tev note">
      <span className="tdot" aria-hidden="true">✎</span>
      <div className="tbody tnote"><div className="tby"><b>{who}</b><small>note</small><span style={{ flex: 1 }} /><small className="ttime">{time}</small></div><p>{e.text}</p></div>
    </li>
  )
  return (
    <li className="tev system">
      <span className="tdot" aria-hidden="true">•</span>
      <div className="tbody tsys"><span>{e.text}</span><small className="ttime">{time}</small></div>
    </li>
  )
}

function NoteBox({ onSave }: { onSave: (t: string) => Promise<void> }) {
  const me = useMe()
  const [t, setT] = useState('')
  const [busy, setBusy] = useState(false)
  async function go() {
    if (!t.trim()) return
    setBusy(true)
    try { await onSave(t); setT(''); toast('Note saved') } catch (e) { toast((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="notebox">
      <span className="nbav">{initials(me.person?.name ?? '?')}</span>
      <div>
        <textarea className="input" rows={2} maxLength={NOTE_MAX} placeholder="Add a note to this person's history…" value={t} onChange={e => setT(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) go() }} />
        <div className="nbfoot"><small className="muted mono">{t.length}/{NOTE_MAX}</small><button className="btn mini" disabled={!t.trim() || busy} onClick={go}>Save note</button></div>
      </div>
    </div>
  )
}

const localDay = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const dayTitle = (ymd: string) => new Date(`${ymd}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
function agoDays(ymd: string) {
  const d = Math.round((new Date(`${localDay(new Date().toISOString())}T12:00:00`).getTime() - new Date(`${ymd}T12:00:00`).getTime()) / 864e5)
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`
}

/* ------------------------------------------------------------------ Scorecard */
/* The first-interview outcome form. Ratings are 1 to 5; every other answer is kept by its
   key in the meeting's form. The questions follow the current form; Black Oasis's final script
   may change them, and the meeting outcome list is a placeholder until then. */
const RATINGS = [['comprehension', 'Comprehension'], ['fluency', 'Fluency'], ['accent', 'Accent'], ['character', 'Character'], ['employment_need', 'Employment need']] as const
const OUTCOMES = ['Passed', 'Failed', 'No show', 'Rescheduled']
type Q = { key: string; label: string; kind: 'choice'; options: string[]; half?: boolean; enables?: string }
  | { key: string; label: string; kind: 'text' | 'long'; max: number; half?: boolean; needs?: [string, string] }
  | { key: string; label: string; kind: 'date'; half?: boolean }
const YES_NO = ['Yes', 'No']
const FORM: Q[] = [
  { key: 'job_hopping', label: 'Job hopping', kind: 'choice', options: YES_NO, half: true },
  { key: 'demeanor', label: 'Professional demeanor', kind: 'choice', options: ['Excellent', 'Good', 'Fair', 'Poor'], half: true },
  { key: 'start_now', label: 'If we wanted you to start working with us immediately, like next week for example, are you able to do that?', kind: 'choice', options: ['Yes', 'No', 'After a notice period'] },
  { key: 'start_date', label: 'Start date', kind: 'date', half: true },
  { key: 'worked_affiliate', label: 'Worked at an affiliate', kind: 'choice', options: YES_NO, half: true },
  { key: 'affiliate_company', label: 'Which affiliated company', kind: 'text', max: 80, half: true, needs: ['worked_affiliate', 'Yes'] },
  { key: 'notice_period', label: 'Notice period', kind: 'text', max: 60, half: true },
  { key: 'intro', label: 'Give me a brief introduction about yourself?', kind: 'long', max: 500 },
  { key: 'experience', label: 'Tell me a little bit about your work experience. Where did you work in the last 3 years and what did you do? (Review the resume and ask relevant questions)', kind: 'long', max: 800 },
  { key: 'education', label: 'Tell me a little bit about your education background?', kind: 'long', max: 500, half: true },
  { key: 'why_major', label: 'Why did you choose your major?', kind: 'long', max: 400, half: true },
  { key: 'not_in_field', label: "Why don't you want a job in the area you are studying?", kind: 'long', max: 400 },
  { key: 'upbringing', label: "Tell me a little bit about your upbringing, if you don't mind?", kind: 'long', max: 600, half: true },
  { key: 'weaknesses', label: 'What are your weaknesses?', kind: 'long', max: 400, half: true },
  { key: 'challenge', label: "What is the biggest challenge you had to face in your life, career, academia or personal? (Nothing too private, please)", kind: 'long', max: 500 },
  { key: 'accomplishment', label: 'What is your biggest accomplishment? Maybe a project you struggled with, or something personal you were able to overcome?', kind: 'long', max: 500 },
  { key: 'success', label: 'In your words, what is your definition of success?', kind: 'long', max: 400, half: true },
  { key: 'spare_time', label: 'What do you do in your spare time?', kind: 'long', max: 300, half: true },
  { key: 'why_apply', label: 'What made you apply? How did you hear about the job?', kind: 'long', max: 400 },
  { key: 'why_hire', label: 'Why should we hire you, and what makes you different from other applicants?', kind: 'long', max: 600 },
  { key: 'uncomfortable', label: 'What is something that happened in another workplace that made you uncomfortable?', kind: 'long', max: 500 },
  { key: 'report_hr', label: 'We have a strong HR staff and a positive culture, so we are very big on our culture. If you saw something wrong, would you report it to HR?', kind: 'choice', options: YES_NO },
  { key: 'crime', label: 'Have you ever been charged with a crime?', kind: 'choice', options: YES_NO, half: true },
  { key: 'us_call_center', label: 'Have you ever worked at a call center for U.S. clients before?', kind: 'choice', options: YES_NO, half: true },
  { key: 'other_nationality', label: 'Do you have any nationality other than Jordanian?', kind: 'choice', options: YES_NO, half: true },
  { key: 'other_nationality_which', label: 'Which nationality', kind: 'text', max: 80, half: true, needs: ['other_nationality', 'Yes'] },
  { key: 'leave_country', label: 'Do you have plans to leave the country for a long period of time in the next 12 months?', kind: 'choice', options: YES_NO },
]

function Scorecards({ a, meetings, loading }: { a: Application; meetings: Interview[]; loading: boolean }) {
  if (loading) return <div className="sk sk-card" />
  if (!meetings.length) return <p className="bempty">No meetings yet. Use <b>Schedule meeting</b> above to book the first interview; its scorecard appears here.</p>
  return (
    <div className="scorecards">
      <p className="pending"><b>{BLACK_OASIS}.</b> These questions follow the current first-interview form, and the outcome list is a placeholder. Both may change when Black Oasis sends the final interview script.</p>
      {meetings.map(m => <Scorecard key={m.id} a={a} m={m} />)}
    </div>
  )
}

function Scorecard({ a, m }: { a: Application; m: Interview }) {
  const r = useRecruit()
  const me = useMe()
  const up = (patch: Parameters<typeof r.updateInterview>[1]) => r.updateInterview(m, patch).catch(e => toast(e.message))
  const setForm = (k: string, v: string) => { if ((m.form[k] ?? '') !== v) up({ form: { ...m.form, [k]: v } }) }
  const rated = Object.keys(m.ratings).length
  async function remove() {
    const v = await ask({ title: 'Delete this meeting?', intro: `Its scorecard${m.recording_path ? ' and recording' : ''} go with it.`, ok: 'Delete', fields: [] })
    if (v) r.removeInterview(m).then(() => r.logEvent(a.id, { kind: 'system', text: `${kindName(m.kind)} on ${m.held_on} deleted` })).catch(e => toast(e.message))
  }
  return (
    <article className="scorecard">
      <h3>{kindName(m.kind)} outcome</h3>
      <div className="schead">
        <div>
          <p><b>Meeting date:</b> {m.held_on.split('-').reverse().join('/')}</p>
          <p><b>From:</b> {m.starts_at?.slice(0, 5) ?? '-'} <b>To:</b> {m.ends_at?.slice(0, 5) ?? '-'}</p>
          <p><b>Type:</b> {kindName(m.kind)}</p>
        </div>
        <div className="scright">
          <p><b>Mode:</b> {m.mode === 'group' ? 'Group' : 'Individual'}</p>
          <label className="field"><span>Status (placeholder)</span>
            <select value={m.outcome} onChange={e => up({ outcome: e.target.value })}>
              <option value="">- None -</option>{OUTCOMES.map(o => <option key={o}>{o}</option>)}
            </select>
          </label>
          <label className="field"><span>Interviewer</span>
            <select value={m.interviewer ?? ''} onChange={e => up({ interviewer: e.target.value || null })}>
              <option value="">Nobody set</option>{me.people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        </div>
      </div>

      <div className="ratings">
        {RATINGS.map(([k, label]) => (
          <div key={k} className="rating">
            <b>{label}</b>
            <StarPick value={m.ratings[k] ?? null} label={label} onChange={v => {
              const next = { ...m.ratings }; if (v === null) delete next[k]; else next[k] = v
              up({ ratings: next })
            }} />
          </div>
        ))}
      </div>
      <small className="muted">{rated} of {RATINGS.length} rated</small>

      <div className="sform">
        {FORM.map(q => <FormField key={q.key} q={q} form={m.form} onSave={setForm} />)}
      </div>
      <div className="scfoot"><span style={{ flex: 1 }} /><button className="btn mini danger" onClick={remove}>Delete meeting</button></div>
    </article>
  )
}

function FormField({ q, form, onSave }: { q: Q; form: Record<string, string>; onSave: (k: string, v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const value = draft ?? form[q.key] ?? ''
  const off = 'needs' in q && q.needs ? form[q.needs[0]] !== q.needs[1] : false
  const cls = `sfield${q.half ? ' half' : ''}${off ? ' off' : ''}`
  if (q.kind === 'choice') return (
    <label className={cls}><span>{q.label}</span>
      <select value={value} onChange={e => onSave(q.key, e.target.value)}><option value="">-</option>{q.options.map(o => <option key={o}>{o}</option>)}</select>
    </label>
  )
  if (q.kind === 'date') return (
    <label className={cls}><span>{q.label}</span><input type="date" value={value} onChange={e => onSave(q.key, e.target.value)} /></label>
  )
  const props = {
    value, maxLength: q.max, disabled: off, onChange: (e: { target: { value: string } }) => setDraft(e.target.value),
    onBlur: () => { if (draft !== null) onSave(q.key, draft.trim()); setDraft(null) },
  }
  return (
    <label className={cls}><span>{q.label}</span>
      {q.kind === 'long' ? <textarea rows={2} {...props} /> : <input {...props} />}
      <small className="muted">{off && q.needs ? `Choose "${q.needs[1]}" above to fill this in.` : `${value.length}/${q.max} characters`}</small>
    </label>
  )
}

function StarPick({ value, label, onChange }: { value: number | null; label: string; onChange: (v: number | null) => void }) {
  return (
    <span className="stars big" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map(n => (
        <button key={n} role="radio" aria-checked={value === n} aria-label={`${n} of 5`} className={value && n <= value ? 'on' : ''}
          onClick={() => onChange(value === n ? null : n)}>★</button>
      ))}
    </span>
  )
}

/* ------------------------------------------------------------------ Extra notes */
function ExtraNotes({ a, meetings, dupes }: { a: Application; meetings: Interview[]; dupes: number }) {
  const r = useRecruit()
  const age = ageOn(a.dob)
  const otherNat = meetings.find(m => m.form.other_nationality === 'Yes')?.form.other_nationality_which
  const flags = [
    age !== null && age < MIN_AGE && `Under ${MIN_AGE}: ${age} years old`,
    a.nationality && !/jordan/i.test(a.nationality) && `Nationality: ${a.nationality}`,
    meetings.some(m => m.form.other_nationality === 'Yes') && `Another nationality${otherNat ? `: ${otherNat}` : ''} (from the scorecard)`,
    dupes > 0 && `${dupes} possible duplicate application${dupes > 1 ? 's' : ''}`,
  ].filter((f): f is string => !!f)
  const setExtra = (k: keyof Extra, v: string) => { if ((a.extra[k] ?? '') !== v) r.updateApplication(a.id, { extra: { ...a.extra, [k]: v } }).catch(e => toast(e.message)) }

  return (
    <div className="extra">
      <div className="pending big">
        <b>{BLACK_OASIS}</b>
        <p>The final <b>interview script</b> and the <b>list of statuses</b> are coming from Black Oasis. Until they arrive, the statuses and the scorecard questions on this card are placeholders, and the script section below is empty.</p>
      </div>

      <section>
        <h3>Flags</h3>
        {flags.length ? <ul className="flags">{flags.map(f => <li key={f}>⚠ {f}</li>)}</ul> : <p className="muted">Nothing to flag from what is on file.</p>}
      </section>

      <section className="xnotes">
        <ExtraBox label="Age" hint={age !== null && age < MIN_AGE ? `They are ${age}: note guardian consent, permits or anything else needed.` : 'Anything about their age that matters for hiring.'} value={a.extra.age ?? ''} onSave={v => setExtra('age', v)} />
        <ExtraBox label="Nationality" hint="Work permits, residency, other nationalities." value={a.extra.nationality ?? ''} onSave={v => setExtra('nationality', v)} />
        <ExtraBox label="Other" hint="Anything else whoever reads the file next should know." value={a.extra.other ?? ''} onSave={v => setExtra('other', v)} />
      </section>

      {a.web_form && (
        <section>
          <h3>From the website{a.reference ? ` · ${a.reference}` : ''}</h3>
          <p className="muted">Every answer exactly as they sent it through the Legacy careers form.</p>
          <dl className="phlist" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '10px 18px' }}>{Object.entries(a.web_form).filter(([, v]) => v).map(([k, v]) => (
            <div key={k}><dt>{k.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())}</dt><dd>{v}</dd></div>
          ))}</dl>
        </section>
      )}

      <section className="placeholders">
        <div className="phcard">
          <h3>Interview script <span className="phtag">Placeholder</span></h3>
          <p className="muted">{BLACK_OASIS} for the script. It will show here, next to the scorecard, once it arrives.</p>
        </div>
        <div className="phcard">
          <h3>Statuses <span className="phtag">Placeholder</span></h3>
          <p className="muted">These stand in until Black Oasis sends the final list:</p>
          <dl className="phlist">{[...PATH, { id: 'rejected' as Stage, name: 'Rejected' }].map(s => (
            <div key={s.id}><dt>{s.name}</dt><dd>{STATUSES[s.id].join(' · ')}</dd></div>
          ))}</dl>
        </div>
      </section>
    </div>
  )
}

function ExtraBox({ label, hint, value, onSave }: { label: string; hint: string; value: string; onSave: (v: string) => void }) {
  const [d, setD] = useState<string | null>(null)
  return (
    <label className="field"><span>{label}</span>
      <textarea rows={3} maxLength={NOTE_MAX} placeholder={hint} value={d ?? value} onChange={e => setD(e.target.value)} onBlur={() => { if (d !== null) onSave(d.trim()); setD(null) }} />
    </label>
  )
}
