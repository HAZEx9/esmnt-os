// Quasar · designed and built by Haze
import { useMemo, useState, type DragEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { useMe } from '../../lib/auth'
import { STAGES, stageName, useApplications, useQuestions, useRecruit, type Application, type Question, type Stage } from '../../data/recruitment'
import { nextStage } from '../../domain/applicants'
import { initials } from '../../domain/people'
import { phoneCountry } from '../../domain/personfile'
import { ask } from '../../components/Ask'
import { toast } from '../../components/Toast'
import { PageSkeleton } from '../../components/Skeleton'
import { PIcon } from '../../components/PersonFile'
import '../../styles/directory.css'
import '../../styles/recruit.css'
import '../../styles/crmlist.css'

/* HR › Recruitment. Every application in one clean list (sort by any column, filter by stage,
   role and source, open a row for the applicant's file); the board, where cards are dragged
   along the hiring path, is the other way to look. The question bank sits behind its own button. */
const remembered = (k: string, d: string) => { try { return localStorage.getItem(k) ?? d } catch { return d } }
const remember = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* fine */ } }

export function Recruitment() {
  const apps = useApplications()
  const qs = useQuestions()
  const [tab, setTab] = useState<'apps' | 'questions'>('apps')
  const [params] = useSearchParams()
  const nav = useNavigate()
  const r = useRecruit()
  const me = useMe()
  if (params.get('open')) return <Navigate to={`/hr/recruitment/${params.get('open')}`} replace />   // older links
  if (!apps.data || !qs.data) return <PageSkeleton />

  /* every role anyone holds or applies for, for the pickers */
  const positions = [...new Set([
    ...me.people.map(p => p.title).filter((t): t is string => !!t && !['CEO', 'COO'].includes(t)),
    ...apps.data.map(a => a.position), ...qs.data.map(q => q.position).filter((p): p is string => !!p),
  ])].sort()

  async function add() {
    const v = await ask({
      title: 'New application', ok: 'Add',
      fields: [
        { name: 'name', label: 'Full name', required: true },
        { name: 'position', label: 'Applying for', type: 'select', options: positions.map(p => ({ value: p, label: p })), value: 'Sales agent' },
        { name: 'email', label: 'Email', type: 'email' },
        { name: 'phone', label: 'Phone' },
        { name: 'source', label: 'Where they came from', placeholder: 'Referral, LinkedIn, walk-in…' },
        { name: 'notes', label: 'Notes', type: 'textarea' },
      ],
    })
    if (!v) return
    try {
      await r.addApplication({ name: v.name.trim(), position: v.position, email: v.email.trim() || null, phone: v.phone.trim() || null, source: v.source.trim(), notes: v.notes.trim() })
      toast(`${v.name.trim()} added to New application`)
    } catch (e) { toast((e as Error).message) }
  }

  const fresh = apps.data.filter(a => a.stage === 'new').length
  if (tab === 'questions') return (
    <div className="page wide recruit crm">
      <button className="pfback" onClick={() => setTab('apps')}><PIcon name="back" size={14} /> Applications</button>
      <header className="crmhead"><div><h1>Interview questions</h1><p>What to ask in each interview, by role.</p></div></header>
      <QuestionBank questions={qs.data} positions={positions} />
    </div>
  )
  return (
    <div className="page wide recruit crm">
      <header className="crmhead">
        <div>
          <h1>Recruitment <span className="crmn">{apps.data.length}</span>{fresh > 0 && <span className="crmnew">{fresh} new</span>}</h1>
          <p>Every application, where it stands, and what happens next.</p>
        </div>
        <span style={{ flex: 1 }} />
        <button className="pfact" onClick={() => setTab('questions')}><PIcon name="notes" size={14} />Interview questions <span className="pfcount">{qs.data.filter(q => q.active).length}</span></button>
        <button className="btn" onClick={add}>Add application</button>
      </header>
      <Apps apps={apps.data} positions={positions} onOpen={id => nav(`/hr/recruitment/${id}`)} />
    </div>
  )
}

/* ------------------------------------------------------------------ the applications */
type SortKey = 'name' | 'stage' | 'position' | 'source' | 'rating' | 'created_at'
const STAGE_ORDER = Object.fromEntries(STAGES.map((s, i) => [s.id, i])) as Record<Stage, number>
const sourceOf = (a: Application) => (a.source ?? '').replace(/\s*\([^)]+\)\s*$/, '').trim()

function Apps({ apps, positions, onOpen }: { apps: Application[]; positions: string[]; onOpen: (id: string) => void }) {
  const r = useRecruit()
  const [q, setQ] = useState('')
  const [role, setRole] = useState('')
  const [source, setSource] = useState('')
  const [stage, setStage] = useState<Stage | ''>('')
  const [layout, setLayoutState] = useState<'list' | 'board'>(() => (remembered('quasar:recruit-layout', 'list') === 'board' ? 'board' : 'list'))
  const setLayout = (l: 'list' | 'board') => { setLayoutState(l); remember('quasar:recruit-layout', l) }
  const [sort, setSort] = useState<{ key: SortKey; up: boolean }>({ key: 'created_at', up: false })
  const sources = useMemo(() => [...new Set(apps.map(sourceOf).filter(Boolean))].sort(), [apps])

  const needle = q.trim().toLowerCase()
  const matched = apps.filter(a => (!role || a.position === role) && (!source || sourceOf(a) === source)
    && (!needle || `${a.name} ${a.name_ar ?? ''} ${a.email ?? ''} ${a.phone ?? ''} ${a.source}`.toLowerCase().includes(needle)))
  const shown = matched.filter(a => !stage || a.stage === stage)
  const sorted = useMemo(() => {
    const val = (a: Application): string | number => sort.key === 'stage' ? STAGE_ORDER[a.stage] : sort.key === 'rating' ? a.rating ?? 0
      : sort.key === 'source' ? sourceOf(a).toLowerCase() : sort.key === 'created_at' ? a.created_at : (a[sort.key] ?? '').toString().toLowerCase()
    return [...shown].sort((x, y) => { const a = val(x), b = val(y); const c = a < b ? -1 : a > b ? 1 : 0; return sort.up ? c : -c })
  }, [shown, sort])

  const move = (a: Application, to: Stage) => {
    if (a.stage === to) return
    r.moveStage(a, to).then(() => toast(`${a.name} moved to ${stageName(to)}`)).catch(e => toast(e.message))
  }
  const head = (key: SortKey, label: string, cls = '') => (
    <th className={cls} aria-sort={sort.key === key ? (sort.up ? 'ascending' : 'descending') : 'none'}>
      <button className={`crmsort${sort.key === key ? ' on' : ''}`} onClick={() => setSort(s => ({ key, up: s.key === key ? !s.up : key !== 'created_at' && key !== 'rating' }))}>
        {label}<span aria-hidden="true">{sort.key === key ? (sort.up ? '↑' : '↓') : ''}</span>
      </button>
    </th>
  )

  return (
    <>
      {/* where everyone stands: one click filters the list to a stage */}
      <div className="crmstages" role="tablist" aria-label="Stage">
        <button role="tab" aria-selected={!stage} className={!stage ? 'on' : ''} onClick={() => setStage('')}>All <b>{matched.length}</b></button>
        {STAGES.map(s => {
          const n = matched.filter(a => a.stage === s.id).length
          return (
            <button key={s.id} role="tab" aria-selected={stage === s.id} className={`st-${s.id}${stage === s.id ? ' on' : ''}${n ? '' : ' none'}`} onClick={() => setStage(stage === s.id ? '' : s.id)}>
              <i className="crmdot" aria-hidden="true" />{s.name} <b>{n}</b>
            </button>
          )
        })}
      </div>

      <div className="crmbar">
        <input className="input" type="search" placeholder="Search name, email, phone or source" aria-label="Find a candidate" value={q} onChange={e => setQ(e.target.value)} />
        <select className="input" aria-label="Role" value={role} onChange={e => setRole(e.target.value)}>
          <option value="">Every role</option>{positions.map(p => <option key={p} value={p}>{p}</option>)}
        </select>
        <select className="input" aria-label="Source" value={source} onChange={e => setSource(e.target.value)}>
          <option value="">Every source</option>{sources.map(p => <option key={p} value={p}>{p}</option>)}
        </select>
        <span style={{ flex: 1 }} />
        <div className="crmseg" role="tablist" aria-label="Layout">
          <button role="tab" aria-selected={layout === 'list'} className={layout === 'list' ? 'on' : ''} onClick={() => setLayout('list')}>List</button>
          <button role="tab" aria-selected={layout === 'board'} className={layout === 'board' ? 'on' : ''} onClick={() => setLayout('board')}>Board</button>
        </div>
      </div>

      {layout === 'list' ? (
        <div className="crmtable">
          <table>
            <thead><tr>
              {head('name', 'Name')}{head('stage', 'Stage · status')}{head('position', 'Role')}{head('source', 'Source')}
              <th>Phone</th>{head('rating', 'Rating')}{head('created_at', 'Applied', 'num')}
            </tr></thead>
            <tbody>
              {sorted.map(a => {
                const c = phoneCountry(a.phone)
                return (
                  <tr key={a.id} onClick={() => onOpen(a.id)} data-pending={a.id.startsWith('tmp-') || undefined}>
                    <td>
                      <button className="crmname" onClick={e => { e.stopPropagation(); onOpen(a.id) }}>
                        <span className="crmav">{initials(a.name)}</span>
                        <span><b>{a.name}</b><small>{a.email || a.name_ar || '—'}</small></span>
                      </button>
                    </td>
                    <td><span className={`crmchip st-${a.stage}`}><i className="crmdot" aria-hidden="true" />{stageName(a.stage)}{a.status && <small>· {a.status}</small>}</span></td>
                    <td>{a.position}</td>
                    <td>{sourceOf(a) || <span className="muted">—</span>}</td>
                    <td className="muted">{c ? `${c.iso} +${c.dial}` : a.phone ? 'Other' : '—'}</td>
                    <td><Stars value={a.rating} small /></td>
                    <td className="num muted" title={new Date(a.created_at).toLocaleString()}>{ago(a.created_at)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {!sorted.length && <p className="bempty crmempty">{apps.length ? 'Nobody matches. Try another stage or clear the search.' : 'No applications yet. Website applications land here on their own.'}</p>}
        </div>
      ) : <Board apps={shown} onOpen={onOpen} move={move} />}
    </>
  )
}

/* the board: one column per stage; drag a card along, or use its arrow */
function Board({ apps, onOpen, move }: { apps: Application[]; onOpen: (id: string) => void; move: (a: Application, to: Stage) => void }) {
  const [over, setOver] = useState<Stage | null>(null)
  const onDrop = (e: DragEvent, stage: Stage) => {
    e.preventDefault(); setOver(null)
    const a = apps.find(x => x.id === e.dataTransfer.getData('text/plain'))
    if (a) move(a, stage)
  }
  return (
    <div className="crmboard">
      {STAGES.map(s => {
        const col = apps.filter(a => a.stage === s.id)
        const next = nextStage(s.id)
        return (
          <section key={s.id} className={`crmcol st-${s.id}${over === s.id ? ' over' : ''}`} aria-label={`${s.name}, ${col.length}`}
            onDragOver={e => { e.preventDefault(); setOver(s.id) }} onDragLeave={() => setOver(o => (o === s.id ? null : o))} onDrop={e => onDrop(e, s.id)}>
            <header><i className="crmdot" aria-hidden="true" /><b>{s.name}</b><span className="pfcount">{col.length}</span></header>
            {col.map(a => (
              <article key={a.id} className="crmcard" draggable onDragStart={e => e.dataTransfer.setData('text/plain', a.id)} data-pending={a.id.startsWith('tmp-') || undefined}>
                <button className="crmcardmain" onClick={() => onOpen(a.id)} aria-label={`Open ${a.name}`}>
                  <b>{a.name}</b><small>{a.position}</small>
                  {a.status && <span className="crmstatus">{a.status}</span>}
                </button>
                <div className="crmcardfoot">
                  <small className="muted">{ago(a.created_at)}{sourceOf(a) ? ` · ${sourceOf(a)}` : ''}</small>
                  {next && <button className="crmnext" onClick={() => move(a, next)} title={`Move to ${stageName(next)}`} aria-label={`Move ${a.name} to ${stageName(next)}`}>→</button>}
                </div>
              </article>
            ))}
            {!col.length && <p className="crmdrop">{s.id === 'new' ? 'New applications land here' : 'Drop here'}</p>}
          </section>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ the question bank */
function QuestionBank({ questions, positions }: { questions: Question[]; positions: string[] }) {
  const r = useRecruit()
  const [role, setRole] = useState('')
  const [text, setText] = useState('')
  const [forRole, setForRole] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const inRole = (q: Question) => !role || !q.position || q.position === role
  const active = useMemo(() => questions.filter(q => q.active && inRole(q)), [questions, role])   // eslint-disable-line react-hooks/exhaustive-deps
  const retired = questions.filter(q => !q.active && inRole(q))

  async function add() {
    const t = text.trim()
    if (!t) return
    try { await r.addQuestion(t, forRole || null); setText('') } catch (e) { toast((e as Error).message) }
  }
  async function remove(q: Question) {
    const v = await ask({ title: 'Remove this question?', intro: `"${q.text}"\n\nIf an interview has already used it, it is retired instead, so that interview keeps its wording.`, ok: 'Remove', fields: [] })
    if (!v) return
    r.removeQuestion(q).then(how => toast(how === 'retired' ? 'Retired - interviews that used it keep it' : 'Question deleted')).catch(e => toast(e.message))
  }
  function saveEdit(q: Question) {
    const t = draft.trim()
    setEditing(null)
    if (t && t !== q.text) r.updateQuestion(q.id, { text: t }).catch(e => toast(e.message))
  }

  return (
    <>
      <div className="qadd card">
        <label className="field"><span>New question</span>
          <textarea rows={2} value={text} placeholder="What do you want to ask?" onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) add() }} />
        </label>
        <div className="qaddrow">
          <label className="tpick"><span>Asked of</span>
            <select value={forRole} onChange={e => setForRole(e.target.value)}><option value="">Every role</option>{positions.map(p => <option key={p}>{p}</option>)}</select>
          </label>
          <span style={{ flex: 1 }} />
          <button className="btn" onClick={add} disabled={!text.trim()}>Add question</button>
        </div>
      </div>

      <div className="rbar">
        <h2 className="qh">{active.length} in use</h2>
        <select className="input" aria-label="Show questions for" value={role} onChange={e => setRole(e.target.value)}>
          <option value="">Every role</option>{positions.map(p => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>
      <ol className="qlist tlist">
        {active.map((q, i) => (
          <li key={q.id} className="qitem" data-pending={q.id.startsWith('tmp-') || undefined}>
            <span className="qn">{i + 1}</span>
            <div className="qbody">
              {editing === q.id
                ? <textarea className="input" rows={2} autoFocus value={draft} onChange={e => setDraft(e.target.value)} onBlur={() => saveEdit(q)}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveEdit(q) } if (e.key === 'Escape') setEditing(null) }} />
                : <button className="qtext" onClick={() => { setEditing(q.id); setDraft(q.text) }} title="Edit">{q.text}</button>}
              <select className="qrole" aria-label="Asked of" value={q.position ?? ''} onChange={e => r.updateQuestion(q.id, { position: e.target.value || null }).catch(er => toast(er.message))}>
                <option value="">Every role</option>{[...new Set([...positions, ...(q.position ? [q.position] : [])])].map(p => <option key={p}>{p}</option>)}
              </select>
            </div>
            <div className="qctl">
              <button className="iconbtn" aria-label="Move up" disabled={i === 0} onClick={() => r.moveQuestion(q, active[i - 1]).catch(e => toast(e.message))}>↑</button>
              <button className="iconbtn" aria-label="Move down" disabled={i === active.length - 1} onClick={() => r.moveQuestion(q, active[i + 1]).catch(e => toast(e.message))}>↓</button>
              <button className="iconbtn" aria-label="Remove" onClick={() => remove(q)}>✕</button>
            </div>
          </li>
        ))}
        {!active.length && <p className="bempty">No questions for this role yet. Add one above.</p>}
      </ol>
      {retired.length > 0 && (
        <details className="retired">
          <summary>{retired.length} retired</summary>
          <ul>{retired.map(q => (
            <li key={q.id}><span>{q.text}</span><button className="satbtn" onClick={() => r.updateQuestion(q.id, { active: true }).catch(e => toast(e.message))}>Bring back</button></li>
          ))}</ul>
        </details>
      )}
    </>
  )
}

/* ------------------------------------------------------------------ small parts */
function Stars({ value, onChange, small }: { value: number | null; onChange?: (v: number | null) => void; small?: boolean }) {
  if (!onChange) return <span className={`stars${small ? ' sm' : ''}`} aria-label={value ? `${value} of 5` : 'Not rated'}>{[1, 2, 3, 4, 5].map(n => <i key={n} className={value && n <= value ? 'on' : ''}>★</i>)}</span>
  return (
    <span className="stars" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map(n => (
        <button key={n} role="radio" aria-checked={value === n} aria-label={`${n} of 5`} className={value && n <= value ? 'on' : ''}
          onClick={() => onChange(value === n ? null : n)}>★</button>
      ))}
    </span>
  )
}


function ago(iso: string) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5)
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 30 ? `${d}d ago` : `${Math.floor(d / 30)}mo ago`
}
