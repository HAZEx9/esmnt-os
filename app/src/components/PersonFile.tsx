// Quasar · designed and built by Haze
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { phoneCountry, phoneDisplay, spanWords, type Country, type Span } from '../domain/personfile'
import '../styles/personfile.css'

/* The person file. Every file about a person (an applicant, a member of staff, a sales lead)
   is laid out the same way: the name with its person code and record number along the top,
   one wide pick for where they stand (stage and status together), a Details card and a Time
   in status card down the left, and tabs on the right (History, Notes, Docs, Money, Calendar,
   and any the kind of file adds). The pages fill the parts; the parts look the same everywhere. */

/* ------------------------------------------------------------------ icons */
const PATHS: Record<string, ReactNode> = {
  back: <path d="M19 12H5m6-6-6 6 6 6" />,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></>,
  send: <path d="M21 3 10 14M21 3l-7 18-4-7-7-4z" />,
  phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />,
  pen: <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />,
  details: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
  person: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c1-4 13-4 14 0" /></>,
  case: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5h6v2M3 12h18" /></>,
  hourglass: <path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9" />,
  history: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
  notes: <><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5M9 13h7M9 17h5" /></>,
  docs: <><path d="M8 3h8l4 4v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2" /><path d="M15 3v5h5" /><circle cx="12" cy="14" r="2.5" /></>,
  money: <><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M7 9v.01M17 15v.01" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  sign: <><path d="M8 3h8l4 4v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2" /><path d="M9 16c1.5-2 2.5-2 3 0s2 1 3-1" /></>,
  star: <path d="m12 4 2.4 5 5.6.7-4.1 3.8 1 5.5L12 16.4 7.1 19l1-5.5L4 9.7 9.6 9z" />,
  scale: <path d="M12 4v16M6 20h12M4 8h16M7 8l-3 7h6zM17 8l-3 7h6z" />,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></>,
  key: <><circle cx="8" cy="15" r="4" /><path d="m11 12 9-9M16 7l3 3" /></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  chev: <path d="m6 9 6 6 6-6" />,
  check: <path d="m5 12 5 5 9-10" />,
}
export type PFIcon = keyof typeof PATHS
export function PIcon({ name, size = 15 }: { name: PFIcon; size?: number }) {
  return <svg className="pfi" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{PATHS[name]}</svg>
}

/* ------------------------------------------------------------------ the page */
export function PersonFile({ className = '', children }: { className?: string; children: ReactNode }) {
  useEffect(() => { window.scrollTo(0, 0) }, [])
  return <div className={`page pfile ${className}`}>{children}</div>
}

/** the name, its person code and record number, and the file's own actions on the right */
export function PFHeader({ back, onBack, name, sub, code, recordNo, avatar, actions }: {
  back: string; onBack: () => void; name: string; sub?: ReactNode; code?: string | null; recordNo?: string | null; avatar?: ReactNode; actions?: ReactNode
}) {
  return (
    <>
      <button className="pfback" onClick={onBack}><PIcon name="back" size={14} /> {back}</button>
      <header className="pfhead">
        {avatar}
        <div className="pfwho">
          <h1>{name}{code && <span className="pfcode" title="Person code">{code}</span>}{recordNo && <span className="pfrec mono" title="Record number">{recordNo}</span>}</h1>
          {sub && <div className="pfsub">{sub}</div>}
        </div>
        <div className="pfacts">{actions}</div>
      </header>
    </>
  )
}

/** a quiet header button: icon and a word */
export function PFAction({ icon, children, onClick, href, disabled, title, tone }: {
  icon: PFIcon; children: ReactNode; onClick?: () => void; href?: string; disabled?: boolean; title?: string; tone?: 'ok' | 'bad'
}) {
  const cls = `pfact${tone ? ` ${tone}` : ''}`
  if (href && !disabled) return <a className={cls} href={href} title={title}><PIcon name={icon} size={14} />{children}</a>
  return <button className={cls} onClick={onClick} disabled={disabled} title={title}><PIcon name={icon} size={14} />{children}</button>
}

/** a ⋯ button holding the rarely used actions (delete, archive) */
export function PFMore({ items }: { items: { label: string; onClick: () => void; tone?: 'bad'; hidden?: boolean }[] }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useOutside(box, open, () => setOpen(false))
  const shown = items.filter(i => !i.hidden)
  if (!shown.length) return null
  return (
    <div className="pfmore" ref={box}>
      <button className="pfact icon" aria-label="More actions" aria-expanded={open} onClick={() => setOpen(o => !o)}><PIcon name="more" size={16} /></button>
      {open && (
        <div className="pfmenu" role="menu">
          {shown.map(i => <button key={i.label} role="menuitem" className={i.tone ?? ''} onClick={() => { setOpen(false); i.onClick() }}>{i.label}</button>)}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ where they stand */
export interface StatusGroup { id: string; name: string; color?: string; statuses: { id: string; name: string }[] }

/** one wide pick: the stage and the status in it, "Applied · New application" */
export function StatusDrop({ groups, stage, status, disabled, onPick, note }: {
  groups: StatusGroup[]; stage: string; status: string | null; disabled?: boolean
  onPick: (stage: string, status: string | null) => void; note?: string
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useOutside(box, open, () => setOpen(false))
  const g = groups.find(x => x.id === stage)
  const st = g?.statuses.find(s => s.id === status)
  return (
    <div className="pfstatus" ref={box} style={{ ['--stc' as string]: g?.color ?? 'var(--accent)' }}>
      <button className="pfstatusbtn" aria-haspopup="listbox" aria-expanded={open} disabled={disabled} onClick={() => setOpen(o => !o)} title={note}>
        <span className="pfdot" aria-hidden="true" />
        <span className="pfstage">{g?.name ?? 'No stage'}</span>
        <span className="pfsep" aria-hidden="true">·</span>{st ? <b>{st.name}</b> : <span className="pfpick">{disabled ? 'No status' : 'Pick a status'}</span>}
        <span style={{ flex: 1 }} />
        <PIcon name="chev" size={14} />
      </button>
      {open && (
        <div className="pfstatuslist" role="listbox" aria-label="Stage and status">
          {groups.map(x => (
            <div key={x.id} className="pfsgroup" style={{ ['--stc' as string]: x.color ?? 'var(--accent)' }}>
              <div className="pfsghead"><span className="pfdot" aria-hidden="true" />{x.name}</div>
              {(x.statuses.length ? x.statuses : [{ id: '', name: x.name }]).map(s => {
                const on = x.id === stage && (s.id || null) === (status || null)
                return (
                  <button key={s.id || x.id} role="option" aria-selected={on} className={on ? 'on' : ''}
                    onClick={() => { setOpen(false); if (!on) onPick(x.id, s.id || null) }}>
                    <span>{s.name}</span>{on && <PIcon name="check" size={13} />}
                  </button>
                )
              })}
            </div>
          ))}
          {note && <p className="pfsnote">{note}</p>}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ the left column */
export function PFCols({ side, children }: { side: ReactNode; children: ReactNode }) {
  return <div className="pfcols"><aside className="pfside">{side}</aside><section className="pfmain">{children}</section></div>
}

export interface PFField { label: string; value?: ReactNode; hint?: string; wide?: boolean }
export interface PFSection { title: string; icon: PFIcon; fields: PFField[]; onEdit?: () => void; extra?: ReactNode }

const isEmpty = (v: ReactNode) => v === null || v === undefined || v === '' || v === false

/** the Details card: titled sections of labelled values; every field shows, an empty one as "Empty" (Haze: show all the data) */
export function DetailsCard({ sections, onEdit, editLabel = 'Edit details' }: { sections: PFSection[]; onEdit?: () => void; editLabel?: string }) {
  return (
    <div className="pfcard">
      <div className="pfcardhead"><PIcon name="details" /><span>Details</span><span style={{ flex: 1 }} />
        {onEdit && <button className="pfpen" onClick={onEdit} aria-label={editLabel} title={editLabel}><PIcon name="pen" size={14} /></button>}
      </div>
      {sections.map(s => {
        const shown = s.fields
        return (
          <div key={s.title} className="pfsec">
            <div className="pfsechead"><span className="pfsecic"><PIcon name={s.icon} size={13} /></span><span>{s.title}</span><span style={{ flex: 1 }} />
              {s.onEdit && <button className="pfpen" onClick={s.onEdit} aria-label={`Edit ${s.title.toLowerCase()}`} title="Edit"><PIcon name="pen" size={13} /></button>}
            </div>
            {shown.length ? (
              <dl className="pfgrid">
                {shown.map(f => (
                  <div key={f.label} className={`pff${f.wide ? ' wide' : ''}`}>
                    <dt>{f.label}</dt>
                    <dd>{isEmpty(f.value) ? <span className="pfnone">Empty</span> : f.value}</dd>
                    {f.hint && <small className="pfhint">{f.hint}</small>}
                  </div>
                ))}
              </dl>
            ) : <p className="pfnone pad">Nothing filled in yet.</p>}
            {s.extra}
          </div>
        )
      })}
    </div>
  )
}

/** a phone number with the flag of the country it dials into */
export function PhoneValue({ phone }: { phone: string | null | undefined }) {
  if (!phone) return null
  return <span className="mono">{phoneDisplay(phone)}</span>
}
export function CountryValue({ phone }: { phone: string | null | undefined }) {
  const c = phoneCountry(phone)
  if (!c) return null
  return <span className="pfcountry"><Flag c={c} />{c.name} <span className="pfmuted">+{c.dial}</span></span>
}

/* simple flags for the region's stripes; any other country shows its letters in a round chip */
const STRIPES: Record<string, string[]> = {
  JO: ['#000', '#fff', '#007a3d'], PS: ['#000', '#fff', '#007a3d'], AE: ['#00732f', '#fff', '#000'], EG: ['#ce1126', '#fff', '#000'],
  SY: ['#ce1126', '#fff', '#000'], IQ: ['#ce1126', '#fff', '#000'], YE: ['#ce1126', '#fff', '#000'], SD: ['#d21034', '#fff', '#000'],
  KW: ['#007a3d', '#fff', '#ce1126'],
}
function Flag({ c }: { c: Country }) {
  const s = STRIPES[c.iso]
  if (!s) return <span className="pfflag txt" aria-hidden="true">{c.iso}</span>
  const hoist = c.iso === 'JO' || c.iso === 'PS' ? '#ce1126' : c.iso === 'AE' ? '#ff0000' : c.iso === 'SD' ? '#007229' : c.iso === 'KW' ? '#000' : null
  return (
    <svg className="pfflag" viewBox="0 0 24 24" aria-hidden="true">
      <defs><clipPath id={`fl-${c.iso}`}><circle cx="12" cy="12" r="11" /></clipPath></defs>
      <g clipPath={`url(#fl-${c.iso})`}>
        {s.map((col, i) => <rect key={i} x="0" y={i * 8} width="24" height="8" fill={col} />)}
        {hoist && (c.iso === 'AE' ? <rect x="0" y="0" width="7" height="24" fill={hoist} /> : <path d={c.iso === 'KW' ? 'M0 0 6 8v8L0 24z' : 'M0 0 13 12 0 24z'} fill={hoist} />)}
        {c.iso === 'JO' && <circle cx="5" cy="12" r="1.4" fill="#fff" />}
        {(c.iso === 'SY' || c.iso === 'IQ') && <><circle cx="9" cy="12" r="1.2" fill="#007a3d" /><circle cx="15" cy="12" r="1.2" fill="#007a3d" /></>}
      </g>
      <circle cx="12" cy="12" r="11" fill="none" stroke="var(--line)" />
    </svg>
  )
}

/** how long they have been where they are, and where they were before */
export function TimeInStatus({ spans, now = Date.now() }: { spans: Span[]; now?: number }) {
  const [more, setMore] = useState(false)
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 30000); return () => clearInterval(t) }, [])
  if (!spans.length) return null
  const [cur, ...before] = spans
  const len = (s: Span) => spanWords((s.to ? new Date(s.to).getTime() : now) - new Date(s.from).getTime())
  return (
    <div className="pfcard">
      <div className="pfcardhead"><PIcon name="hourglass" /><span>Time in status</span></div>
      <div className="pftis now">
        <span className={`pfchip${cur.tone ? ` ${cur.tone}` : ''}`}>{cur.label}</span>
        <span className="pftislen">{len(cur)} · now</span>
      </div>
      {before.length > 0 && (
        <>
          {more && before.map((s, i) => (
            <div key={i} className="pftis">
              <span className={`pfchip quiet${s.tone ? ` ${s.tone}` : ''}`}>{s.label}</span>
              <span className="pftislen">{len(s)} · until {new Date(s.to!).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
            </div>
          ))}
          <button className="pfempty" onClick={() => setMore(m => !m)}>{more ? 'Hide earlier statuses' : `Show ${before.length} earlier status${before.length === 1 ? '' : 'es'}`}</button>
        </>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ the tabs */
export interface PFTab<T extends string> { id: T; name: string; icon: PFIcon; count?: number; bad?: boolean; extra?: boolean }

/** History, Notes, Docs, Money, Calendar, then the file's own tabs after a gap */
export function PFTabs<T extends string>({ tabs, tab, onTab }: { tabs: PFTab<T>[]; tab: T; onTab: (t: T) => void }) {
  return (
    <div className="pftabs" role="tablist" aria-label="File">
      {tabs.map((t, i) => (
        <button key={t.id} role="tab" aria-selected={tab === t.id} className={`${tab === t.id ? 'on' : ''}${t.extra && !tabs[i - 1]?.extra ? ' gap' : ''}`} onClick={() => onTab(t.id)}>
          <PIcon name={t.icon} size={14} />{t.name}{t.count !== undefined && t.count > 0 && <span className={`pfcount${t.bad ? ' bad' : ''}`}>{t.count}</span>}
        </button>
      ))}
    </div>
  )
}

/** the panel under the tabs: a small title with its icon, and the panel's own buttons */
export function PFPanel({ title, icon, actions, children }: { title: string; icon: PFIcon; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="pfpanel">
      <div className="pfpanelhead"><PIcon name={icon} /><span>{title}</span><span style={{ flex: 1 }} />{actions}</div>
      {children}
    </div>
  )
}

function useOutside(ref: RefObject<HTMLElement | null>, on: boolean, close: () => void) {
  useEffect(() => {
    if (!on) return
    const down = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [ref, on, close])
}
