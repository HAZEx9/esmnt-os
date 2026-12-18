// Quasar · designed and built by Haze
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useMe } from '../../lib/auth'
import { useApplications, stageName, type Application } from '../../data/recruitment'
import { isActive, initials, type Person } from '../../domain/people'
import { longDate } from '../../domain/dates'
import { PageSkeleton } from '../../components/Skeleton'
import { toast } from '../../components/Toast'
import '../../styles/directory.css'
import '../../styles/recruit.css'

type Kind = 'all' | 'active' | 'left' | 'applicants'
type Row =
  | { kind: 'active' | 'left'; key: string; name: string; role: string; person: Person; from: string | null; to: string | null; note: string; contact: string }
  | { kind: 'applicant'; key: string; name: string; role: string; app: Application; from: string; to: null; note: string; contact: string }

/* HR › People: everyone who works here, everyone who has, and everyone who applied and was not
   hired - one list you can search. Staff open their file; an applicant opens in Recruitment. */
export function People() {
  const me = useMe()
  const apps = useApplications()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<Kind>('all')
  if (!apps.data) return <PageSkeleton />

  const contact = (email: string | null | undefined, phone: string | null | undefined) => [email, phone].filter(Boolean).join(' · ')
  const staff: Row[] = me.everyone.map(p => ({
    kind: isActive(p) ? 'active' as const : 'left' as const, key: p.id, name: p.name, role: p.title ?? '', person: p,
    from: p.start_date, to: isActive(p) ? null : p.end_date ?? null, note: p.left_reason ?? '', contact: contact(p.email, p.phone),
  }))
  /* applicants who did not become staff: anyone still in the pipeline or turned down */
  const applicants: Row[] = apps.data.filter(a => !a.person_id && a.stage !== 'employed').map(a => ({
    kind: 'applicant' as const, key: a.id, name: a.name, role: a.position, app: a,
    from: a.created_at.slice(0, 10), to: null, note: stageName(a.stage), contact: contact(a.email, a.phone),
  }))
  const all = [
    ...staff.filter(r => r.kind === 'active').sort((a, b) => a.name.localeCompare(b.name)),
    ...staff.filter(r => r.kind === 'left').sort((a, b) => (b.to ?? '').localeCompare(a.to ?? '')),
    ...applicants.sort((a, b) => b.from!.localeCompare(a.from!)),
  ]
  const count = (k: Kind) => (k === 'all' ? all.length : all.filter(r => (k === 'applicants' ? r.kind === 'applicant' : r.kind === k)).length)
  const needle = q.trim().toLowerCase()
  const shown = all.filter(r =>
    (kind === 'all' || (kind === 'applicants' ? r.kind === 'applicant' : r.kind === kind)) &&
    (!needle || `${r.name} ${"person" in r ? r.person.real_name ?? "" : ""} ${r.role} ${r.contact} ${r.note}`.toLowerCase().includes(needle)))

  function exportCsv() {
    const cell = (v: string | null | undefined) => `"${(v ?? '').replace(/"/g, '""')}"`
    const lines = [['Name', 'Role', 'Status', 'Started / applied', 'Left', 'Note', 'Contact'].join(',')]
    for (const r of shown) lines.push([r.name, r.role, r.kind === 'applicant' ? 'Applicant' : r.kind === 'active' ? 'Active' : 'Left', r.from, r.to, r.note, r.contact].map(cell).join(','))
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }))
    a.download = 'quasar-people.csv'; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    toast(`Exported ${shown.length} ${shown.length === 1 ? 'person' : 'people'}`)
  }

  const tiles: { id: Kind; name: string }[] = [
    { id: 'all', name: 'Everyone' }, { id: 'active', name: 'Active staff' }, { id: 'left', name: 'Former staff' }, { id: 'applicants', name: 'Applicants not hired' },
  ]
  return (
    <div className="page wide register">
      <header className="page-head">
        <div>
          <h1>People</h1>
          <p>Everyone who works here, everyone who has, and everyone who applied.</p>
        </div>
        <button className="btn ghost" onClick={exportCsv} disabled={!shown.length}>Export CSV</button>
      </header>

      <div className="tiles" role="group" aria-label="Show">
        {tiles.map(t => (
          <button key={t.id} className={`tile${kind === t.id ? ' on' : ''}`} aria-pressed={kind === t.id} onClick={() => setKind(t.id)}>
            <span>{t.name}</span><b>{count(t.id)}</b>
          </button>
        ))}
      </div>

      <div className="rbar">
        <input className="input" type="search" placeholder="Search by name, role, email or phone" aria-label="Search people"
          value={q} onChange={e => setQ(e.target.value)} style={{ flex: '1 1 320px' }} />
        <small className="muted">{shown.length} shown</small>
      </div>

      <div className="ftable reg" role="table" aria-label="People">
        <div className="frow fhead" role="row">
          <span role="columnheader">Person</span><span role="columnheader">Status</span>
          <span role="columnheader">Started</span><span role="columnheader">Left</span><span role="columnheader">Contact</span>
        </div>
        <div className="tlist">
          {shown.map(r => (
            <button key={`${r.kind}-${r.key}`} className="frow" role="row"
              onClick={() => nav(r.kind === 'applicant' ? `/hr/recruitment/${r.key}` : `/hr/people/${r.key}`)}>
              <span className="fwho" role="cell">
                <span className="av">{initials(r.name)}</span>
                <span><b>{r.name}</b><small>{r.role || 'No title'}</small></span>
              </span>
              <span role="cell">
                {r.kind === 'active' && <span className="rpill ok">Active</span>}
                {r.kind === 'left' && <span className="rpill" title={r.note || undefined}>Left{r.note ? ` · ${r.note}` : ''}</span>}
                {r.kind === 'applicant' && <span className={`rpill app st-${r.app.stage}`}><i className="dot" />{r.note}</span>}
              </span>
              <span role="cell" className="rdate" data-label={r.kind === 'applicant' ? 'Applied' : 'Started'}>{r.from ? longDate(r.from) : '–'}</span>
              <span role="cell" className="rdate" data-label="Left">{r.to ? longDate(r.to) : '–'}</span>
              <span role="cell" className="rcontact">{r.contact || '–'}</span>
            </button>
          ))}
          {!shown.length && <div className="fempty">{needle ? `Nobody matches “${q}”.` : 'Nobody here yet.'}</div>}
        </div>
      </div>

    </div>
  )
}
