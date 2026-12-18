// Quasar · designed and built by Haze
import { useEffect, useMemo, useState, type DragEvent } from 'react'
import { Avatar } from '../../components/Avatar'
import { useNavigate, useSearchParams } from 'react-router'
import { useMe } from '../../lib/auth'
import {
  useActivity, useFields, useFollowUps, usePipelines, useRecords, useSales, useStages, useStatuses, useViews,
  type Field, type SalesRecord, type Stage, type Status,
} from '../../data/pipeline'
import { DEFAULT_COLUMNS, fieldDefs, matches, nextFollowUps, type FieldDef } from '../../domain/salesRules'
import { money } from '../../domain/money'
import { initials } from '../../domain/people'
import { ask } from '../../components/Ask'
import { toast } from '../../components/Toast'
import { PageSkeleton } from '../../components/Skeleton'
import {
  CountryValue, DetailsCard, PersonFile, PFAction, PFCols, PFHeader, PFMore, PFPanel, PFTabs, PhoneValue, StatusDrop, TimeInStatus,
  type PFTab, type StatusGroup,
} from '../../components/PersonFile'
import { phoneCountry, spansFrom, splitName } from '../../domain/personfile'
import { DebtsPanel, LeadMoney, programName, qualification, useDebtCount, useLeadSections } from './LeadDebts'
import { callCheck } from '../../domain/tcpa'
import '../../styles/directory.css'
import '../../styles/recruit.css'
import '../../styles/sales.css'
import '../../styles/crmlist.css'

const stored = (k: string, d: string) => { try { return localStorage.getItem(k) ?? d } catch { return d } }
const remember = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* fine */ } }
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

/* Sales › Pipeline. Pipelines as tabs; a saved view, a search, stage and owner filters and
   Active / Archived narrow the records; a list (with mass edit) or a board (drag a card to
   another stage). A record opens as its own page with its fields, follow-ups and activity. */
export function Pipeline() {
  const me = useMe()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const pipelines = usePipelines(), stagesQ = useStages(), statusesQ = useStatuses(), fieldsQ = useFields(), viewsQ = useViews(), fuQ = useFollowUps()
  const live = (pipelines.data ?? []).filter(p => p.active)
  const pid = params.get('p') && live.some(p => p.id === params.get('p')) ? params.get('p')! : live[0]?.id ?? null
  const recordsQ = useRecords(pid)
  const sales = useSales()
  const [viewId, setViewId] = useState('')
  const [q, setQ] = useState('')
  const [stageF, setStageF] = useState<string | null>(null)
  const [ownerF, setOwnerF] = useState('')
  const [archived, setArchived] = useState(false)
  const [layout, setLayoutState] = useState<'list' | 'board'>(() => (stored('quasar:sales-layout', 'list') === 'board' ? 'board' : 'list'))
  const [sel, setSel] = useState<Set<string>>(new Set())
  const open = params.get('open')
  const setLayout = (l: 'list' | 'board') => { setLayoutState(l); remember('quasar:sales-layout', l) }
  const go = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k) }
    setParams(next, { replace: !patch.open })   /* opening a record is a real step, so Back returns */
  }
  useEffect(() => { setSel(new Set()); setViewId(''); setStageF(null) }, [pid])

  const stages = useMemo(() => (stagesQ.data ?? []).filter(s => s.pipeline_id === pid && s.active), [stagesQ.data, pid])
  const statuses = statusesQ.data ?? []
  const fields = useMemo(() => (fieldsQ.data ?? []).filter(f => f.active && (!f.pipeline_id || f.pipeline_id === pid)), [fieldsQ.data, pid])
  const views = (viewsQ.data ?? []).filter(v => v.pipeline_id === pid)
  const next = useMemo(() => nextFollowUps(fuQ.data ?? []), [fuQ.data])
  const defs = useMemo(() => (pid ? fieldDefs(pid, stagesQ.data ?? [], statuses, fieldsQ.data ?? [], me.people) : []), [pid, stagesQ.data, statuses, fieldsQ.data, me.people])

  if (!pipelines.data || !stagesQ.data || !statusesQ.data || !fieldsQ.data || !viewsQ.data || !fuQ.data) return <PageSkeleton />
  if (!pid) return <div className="page"><div className="clempty">No pipelines yet.{me.can.full && <> <button className="btn mini" onClick={() => nav('/sales/settings')}>Create one</button></>}</div></div>
  if (!recordsQ.data) return <PageSkeleton />

  /* a record opens as its own page; Back (or the link at the top) returns to the list as you left it */
  const openRec = open ? recordsQ.data.find(r => r.id === open) : undefined
  if (open && openRec) {
    const pstages = (stagesQ.data ?? []).filter(s => s.pipeline_id === openRec.pipeline_id && s.active)
    return <RecordPage key={openRec.id} record={openRec} stages={pstages} statuses={statuses} fields={fields}
      editable={me.can.full || openRec.owner === me.person?.id} onClose={() => (history.state?.idx > 0 ? nav(-1) : go({ open: null }))} />
  }

  const view = views.find(v => v.id === viewId)
  const columns = (view?.columns.length ? view.columns : DEFAULT_COLUMNS).filter(c => defs.some(d => d.key === c))
  const needle = q.trim().toLowerCase()
  const myId = me.person?.id ?? null
  const inScope = recordsQ.data.filter(r => r.archived === archived
    && (!needle || `${r.name} ${r.company} ${r.phone} ${r.email}`.toLowerCase().includes(needle))
    && (!ownerF || (ownerF === '@me' ? r.owner === myId : r.owner === ownerF))
    && (!view || matches(r, view, defs, next, myId)))
  const shown = inScope.filter(r => !stageF || r.stage_id === stageF)
  const picked = shown.filter(r => sel.has(r.id))
  const canEdit = (r: SalesRecord) => me.can.full || r.owner === myId

  /* follow-ups that need you: overdue, or due before the end of today */
  const endToday = new Date(); endToday.setHours(23, 59, 59, 999)
  const mine = (fuQ.data).filter(f => !f.done && f.assignee === myId && new Date(f.due_at) <= endToday)
  const overdue = mine.filter(f => new Date(f.due_at) < new Date()).length

  async function newRecord() {
    const v = await ask({
      title: 'New record', ok: 'Add',
      fields: [
        { name: 'name', label: 'Name', required: true },
        { name: 'company', label: 'What they do', placeholder: 'Their job or situation, if they said' },
        { name: 'phone', label: 'Phone', type: 'text' },
        { name: 'email', label: 'Email', type: 'email' },
        { name: 'source', label: 'Source', placeholder: 'Referral, website, cold call…' },
        { name: 'value', label: 'Value (JOD)', type: 'number', min: '0', value: '0' },
        { name: 'stage', label: 'Stage', type: 'select', options: stages.map(s => ({ value: s.id, label: s.name })) },
        { name: 'owner', label: 'Owner', type: 'select', value: myId ?? '', options: me.people.map(p => ({ value: p.id, label: p.name })) },
      ],
    })
    if (!v) return
    const firstStatus = statuses.filter(s => s.stage_id === v.stage && s.active)[0]?.id ?? null
    try {
      const id = await sales.addRecord({ pipeline_id: pid!, stage_id: v.stage, status_id: firstStatus, name: v.name.trim(), company: v.company.trim(), phone: v.phone.trim(),
        email: v.email.trim(), source: v.source.trim(), value: Math.max(0, Number(v.value) || 0), owner: v.owner || null, custom: {} })
      toast(`${v.name.trim()} added`); go({ open: id })
    } catch (e) { toast((e as Error).message) }
  }

  /* ---- mass edit ---- */
  const mass = {
    async stage(stageId: string) {
      const st = statuses.filter(s => s.stage_id === stageId && s.active)[0]?.id ?? null
      await sales.updateMany(picked, { stage_id: stageId, status_id: st }).then(() => toast(`${picked.length} moved`)).catch(e => toast(e.message))
    },
    async owner(owner: string) { await sales.updateMany(picked, { owner: owner || null }).then(() => toast(`${picked.length} reassigned`)).catch(e => toast(e.message)) },
    async archive(on: boolean) { await sales.updateMany(picked, { archived: on }).then(() => { toast(`${picked.length} ${on ? 'archived' : 'restored'}`); setSel(new Set()) }).catch(e => toast(e.message)) },
    async remove() {
      if (!(await ask({ title: `Delete ${picked.length} ${picked.length === 1 ? 'record' : 'records'}?`, intro: 'Their activity and follow-ups go with them. This cannot be undone.', ok: 'Delete', fields: [] }))) return
      await sales.removeRecords(picked).then(() => { toast('Deleted'); setSel(new Set()) }).catch(e => toast(e.message))
    },
  }
  const allPicked = shown.length > 0 && shown.every(r => sel.has(r.id))

  return (
    <div className="page wide sales crm">
      <header className="crmhead">
        <div>
          <h1>Pipeline <span className="crmn">{inScope.length}</span></h1>
          <p>Every lead and client, where they stand, and what happens next.</p>
        </div>
        <span style={{ flex: 1 }} />
        {live.length > 1 && live.length <= 4 && (
          <div className="crmseg" role="tablist" aria-label="Pipelines">
            {live.map(p => (
              <button key={p.id} role="tab" aria-selected={p.id === pid} className={p.id === pid ? 'on' : ''} onClick={() => go({ p: p.id, open: null })}>
                <i className="crmdot" style={{ background: p.color, marginRight: 6 }} />{p.name}
              </button>
            ))}
          </div>
        )}
        {live.length > 4 && (
          /* one pipeline per product, so a list rather than tabs: the company's own, then products */
          <div className="crmpipe">
            <select className="input" value={pid} aria-label="Pipeline" onChange={e => go({ p: e.target.value, open: null })}>
              {live.some(p => !p.product_id) && <optgroup label="ESMNT">{live.filter(p => !p.product_id).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>}
              {live.some(p => p.product_id) && <optgroup label="Products">{live.filter(p => p.product_id).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>}
            </select>
          </div>
        )}
        {me.can.full && <button className="pfact" onClick={() => nav('/sales/builder')}>Edit views</button>}
        <button className="btn" onClick={newRecord}>New lead</button>
      </header>

      {mine.length > 0 && (
        <button className="attention" onClick={() => nav('/sales/followups')}>
          <b>{mine.length} follow-up{mine.length === 1 ? '' : 's'} need you today</b>
          {overdue > 0 && <span className="overdue">{overdue} overdue</span>}
          <span className="go">Open follow-ups →</span>
        </button>
      )}

      {/* the stages, counted and totalled; a click filters to one */}
      <div className="crmstages" role="tablist" aria-label="Stages">
        <button role="tab" aria-selected={!stageF} className={!stageF ? 'on' : ''} onClick={() => setStageF(null)}>All <b>{inScope.length}</b></button>
        {stages.map(s => {
          const rs = inScope.filter(r => r.stage_id === s.id)
          const total = rs.reduce((n, r) => n + Number(r.value), 0)
          return (
            <button key={s.id} role="tab" aria-selected={stageF === s.id} className={`${stageF === s.id ? 'on' : ''}${rs.length ? '' : ' none'}`} style={{ ['--stc' as string]: s.color }}
              onClick={() => setStageF(f => (f === s.id ? null : s.id))} title={money(total)}>
              <i className="crmdot" aria-hidden="true" />{s.name} <b>{rs.length}</b>{total > 0 && <small className="crmsum">{money(total)}</small>}
            </button>
          )
        })}
      </div>

      <div className="crmbar">
        <input className="input" type="search" placeholder="Search name, phone or email" aria-label="Search leads" value={q} onChange={e => setQ(e.target.value)} />
        <select className="input" aria-label="Saved view" value={viewId} onChange={e => setViewId(e.target.value)}>
          <option value="">All leads</option>{views.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
        <select className="input" aria-label="Owner" value={ownerF} onChange={e => setOwnerF(e.target.value)}>
          <option value="">Everyone's</option><option value="@me">Mine</option>{me.people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <span style={{ flex: 1 }} />
        <div className="crmseg" role="group" aria-label="Show">
          <button className={!archived ? 'on' : ''} aria-pressed={!archived} onClick={() => setArchived(false)}>Active</button>
          <button className={archived ? 'on' : ''} aria-pressed={archived} onClick={() => setArchived(true)}>Archived</button>
        </div>
        <div className="crmseg" role="group" aria-label="Layout">
          <button className={layout === 'list' ? 'on' : ''} aria-pressed={layout === 'list'} onClick={() => setLayout('list')}>List</button>
          <button className={layout === 'board' ? 'on' : ''} aria-pressed={layout === 'board'} onClick={() => setLayout('board')}>Board</button>
        </div>
      </div>

      {layout === 'list' ? (
        <>
          {picked.length > 0 && (
            <div className="massbar" role="region" aria-label="Mass edit">
              <b>{picked.length} selected</b>
              <select className="input" aria-label="Move to stage" value="" onChange={e => e.target.value && mass.stage(e.target.value)}>
                <option value="">Move to stage…</option>{stages.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <select className="input" aria-label="Assign to" value="" onChange={e => e.target.value && mass.owner(e.target.value === '-' ? '' : e.target.value)}>
                <option value="">Assign to…</option><option value="-">Nobody</option>{me.people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <button className="btn mini ghost" onClick={() => mass.archive(!archived)}>{archived ? 'Restore' : 'Archive'}</button>
              {me.can.full && <button className="btn mini danger" onClick={mass.remove}>Delete</button>}
              <span style={{ flex: 1 }} />
              <button className="satbtn" onClick={() => setSel(new Set())}>Clear</button>
            </div>
          )}
          <div className="crmtable">
            <table className="srecs">
              <thead>
                <tr>
                  <th className="ck"><input type="checkbox" aria-label="Select all" checked={allPicked} onChange={e => setSel(e.target.checked ? new Set(shown.map(r => r.id)) : new Set())} /></th>
                  <th>Name</th>
                  {columns.map(c => <th key={c} className={c === 'value' ? 'num' : undefined}>{defs.find(d => d.key === c)?.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {shown.map(r => (
                  <tr key={r.id} className={sel.has(r.id) ? 'picked' : undefined} data-pending={r.id.startsWith('tmp-') || undefined}>
                    <td className="ck"><input type="checkbox" aria-label={`Select ${r.name}`} checked={sel.has(r.id)}
                      onChange={e => setSel(s => { const n = new Set(s); if (e.target.checked) n.add(r.id); else n.delete(r.id); return n })} /></td>
                    <td><button className="crmname" onClick={() => go({ open: r.id })}><span className="crmav">{initials(r.name)}</span><span><b>{r.name}</b><small>{r.phone || r.email || '–'}</small></span></button></td>
                    {columns.map(c => <td key={c} className={c === 'value' ? 'num' : undefined}><Cell r={r} k={c} defs={defs} stages={stages} statuses={statuses} people={me.everyone} next={next} /></td>)}
                  </tr>
                ))}
                {!shown.length && <tr><td colSpan={columns.length + 2}>{needle || view || ownerF || stageF ? 'Nothing matches these filters.' : archived ? 'Nothing archived.' : 'No records yet. Add the first with New record.'}</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <Board stages={stages.filter(s => !stageF || s.id === stageF)} statuses={statuses} records={shown} canEdit={canEdit} next={next}
          onOpen={id => go({ open: id })}
          onMove={(r, stageId) => {
            const st = statuses.filter(s => s.stage_id === stageId && s.active)[0]?.id ?? null
            sales.updateRecord(r, { stage_id: stageId, status_id: st }).catch(e => toast(e.message))
          }} />
      )}

    </div>
  )
}

/* one cell of the list, by column */
function Cell({ r, k, defs, stages, statuses, people, next }: {
  r: SalesRecord; k: string; defs: FieldDef[]; stages: Stage[]; statuses: Status[]; people: { id: string; name: string }[]; next: Map<string, { due_at: string }>
}) {
  switch (k) {
    case 'stage': {
      const s = stages.find(x => x.id === r.stage_id), st = statuses.find(x => x.id === r.status_id)
      return <span className="stagepill" style={{ ['--sc' as string]: s?.color ?? 'var(--mute)' }}><i />{s?.name ?? '–'}{st && <small> · {st.name}</small>}</span>
    }
    case 'status': return <>{statuses.find(x => x.id === r.status_id)?.name ?? '–'}</>
    case 'owner': return <>{people.find(p => p.id === r.owner)?.name ?? '–'}</>
    case 'value': return <>{money(Number(r.value))}</>
    case 'created': return <>{day(r.created_at)}</>
    case 'followup': {
      const f = next.get(r.id)
      if (!f) return <span className="muted">–</span>
      const late = new Date(f.due_at) < new Date()
      return <span className={late ? 'late' : undefined}>{day(f.due_at)}{late ? ' · overdue' : ''}</span>
    }
    default: {
      const d = defs.find(x => x.key === k)
      const raw = k.startsWith('custom.') ? r.custom?.[k.slice(7)] : (r as unknown as Record<string, unknown>)[k]
      if (raw === null || raw === undefined || raw === '') return <span className="muted">–</span>
      return <>{d?.kind === 'date' ? day(String(raw)) : String(raw)}</>
    }
  }
}

/* the board: a column per stage; drag a card to move it */
function Board({ stages, statuses, records, canEdit, next, onOpen, onMove }: {
  stages: Stage[]; statuses: Status[]; records: SalesRecord[]; canEdit: (r: SalesRecord) => boolean; next: Map<string, { due_at: string }>
  onOpen: (id: string) => void; onMove: (r: SalesRecord, stageId: string) => void
}) {
  const me = useMe()
  const [over, setOver] = useState<string | null>(null)
  const drop = (e: DragEvent, stageId: string) => {
    e.preventDefault(); setOver(null)
    const r = records.find(x => x.id === e.dataTransfer.getData('text/plain'))
    if (!r || r.stage_id === stageId) return
    if (!canEdit(r)) { toast('Only its owner or a supervisor can move this record.'); return }
    onMove(r, stageId)
  }
  return (
    <div className="board sboard">
      {stages.map(s => {
        const col = records.filter(r => r.stage_id === s.id)
        return (
          <section key={s.id} className={`bcol${over === s.id ? ' over' : ''}`} style={{ ['--stc' as string]: s.color }} aria-label={`${s.name}, ${col.length}`}
            onDragOver={e => { e.preventDefault(); setOver(s.id) }} onDragLeave={() => setOver(o => (o === s.id ? null : o))} onDrop={e => drop(e, s.id)}>
            <header><i className="dot" /><b>{s.name}</b><span className="segn">{col.length}</span></header>
            <small className="coltotal">{money(col.reduce((n, r) => n + Number(r.value), 0))}</small>
            <div className="bcards">
              {col.map(r => {
                const f = next.get(r.id), late = f && new Date(f.due_at) < new Date()
                return (
                  <article key={r.id} className="acard scard" draggable={canEdit(r)} onDragStart={e => e.dataTransfer.setData('text/plain', r.id)}>
                    <button className="acmain" onClick={() => onOpen(r.id)} aria-label={`Open ${r.name}`}>
                      <span className="acwho"><b>{r.name}</b><small>{r.phone || r.email || '–'} · {statuses.find(x => x.id === r.status_id)?.name ?? ''}</small></span>
                    </button>
                    <div className="scfoot">
                      <b className="sval">{money(Number(r.value))}</b>
                      {f && <small className={late ? 'late' : 'muted'}>{late ? 'Overdue' : day(f.due_at)}</small>}
                      <Avatar id={r.owner} name={me.everyone.find(p => p.id === r.owner)?.name} size={22} />
                    </div>
                  </article>
                )
              })}
              {!col.length && <p className="bempty">Drag a card here.</p>}
            </div>
          </section>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ one record */
/* A lead's file, in the person file layout every file about a person shares (components/PersonFile). */
type LeadTab = 'debts' | 'history' | 'notes' | 'docs' | 'money' | 'calendar'

function RecordPage({ record: r, stages, statuses, fields, editable, onClose }: {
  record: SalesRecord; stages: Stage[]; statuses: Status[]; fields: Field[]; editable: boolean; onClose: () => void
}) {
  const me = useMe()
  const sales = useSales()
  const act = useActivity(r.id)
  const fu = useFollowUps()
  const [tab, setTab] = useState<LeadTab>('debts')
  const leadSections = useLeadSections(r, editable)
  const debtCount = useDebtCount(r.id)
  const [noteText, setNoteText] = useState('')
  useEffect(() => {
    document.querySelector('.stage')?.scrollTo({ top: 0 })
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target as HTMLElement).closest('input, textarea, select, dialog, [role="listbox"], [role="menu"]')) onClose() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose])

  const save = (patch: Partial<SalesRecord>) => sales.updateRecord(r, patch).then(() => toast('Saved')).catch(e => toast(e.message))
  const stage = stages.find(s => s.id === r.stage_id)
  const pipe = usePipelines().data?.find(x => x.id === r.pipeline_id)
  const who = (id: string | null) => me.everyone.find(p => p.id === id)?.name ?? 'Someone'
  const canOwn = me.can.full || r.owner === me.person?.id
  const mine = (fu.data ?? []).filter(f => f.record_id === r.id)
  const open = mine.filter(f => !f.done).sort((a, b) => a.due_at.localeCompare(b.due_at))
  const done = mine.filter(f => f.done).sort((a, b) => b.due_at.localeCompare(a.due_at))
  const activity = act.data ?? []
  const notes = activity.filter(a => a.kind === 'note' || a.kind === 'call')
  const won = stage?.outcome === 'won', lost = stage?.outcome === 'lost'

  const groups: StatusGroup[] = stages.map(s => ({ id: s.id, name: s.name, color: s.color, statuses: statuses.filter(x => x.stage_id === s.id && x.active).map(x => ({ id: x.id, name: x.name })) }))
  /* the current stretch is named by where the record stands now, whatever its activity says */
  const spans = leadSpans(r, activity).map((x, i) => (i === 0 ? { ...x, label: statuses.find(s => s.id === r.status_id)?.name ?? stage?.name ?? x.label } : x))

  async function editDetails() {
    const v = await ask({
      title: `Edit ${r.name}`, ok: 'Save',
      fields: [
        { name: 'name', label: 'Name', value: r.name, required: true },
        { name: 'company', label: 'What they do', value: r.company, placeholder: 'Their job or situation' },
        { name: 'phone', label: 'Phone', value: r.phone, placeholder: '+962 7…', pair: true },
        { name: 'email', label: 'Email', type: 'email', value: r.email, pair: true },
        { name: 'source', label: 'Source', value: r.source, placeholder: 'Website, referral, cold call…', pair: true },
        { name: 'heard_via', label: 'Heard about us via', value: r.heard_via ?? '', placeholder: 'Who or what sent them', pair: true },
        { name: 'value', label: 'Value (JOD)', type: 'number', min: '0', value: String(r.value), pair: true },
        ...(canOwn ? [{ name: 'owner', label: 'Owner', type: 'select' as const, value: r.owner ?? '', options: [{ value: '', label: 'Nobody' }, ...me.people.map(p => ({ value: p.id, label: p.name }))], pair: true }] : []),
        ...fields.map(f => ({
          name: `c.${f.id}`, label: f.label, value: r.custom?.[f.id] == null ? '' : String(r.custom[f.id]),
          type: (f.type === 'select' ? 'select' : f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text') as 'select' | 'number' | 'date' | 'text',
          options: f.type === 'select' ? [{ value: '', label: '–' }, ...f.options.map(o => ({ value: o, label: o }))] : undefined,
        })),
      ],
    })
    if (!v) return
    const custom = { ...r.custom }
    for (const f of fields) { const x = v[`c.${f.id}`]; custom[f.id] = x === '' ? null : f.type === 'number' ? Number(x) : x }
    const patch: Partial<SalesRecord> = { name: v.name, company: v.company, phone: v.phone, email: v.email, source: v.source, value: Math.max(0, Number(v.value) || 0), custom }
    if (v.heard_via !== (r.heard_via ?? '')) patch.heard_via = v.heard_via
    if (canOwn && (v.owner || null) !== r.owner) patch.owner = v.owner || null
    save(patch)
  }
  async function book() {
    const when = new Date(); when.setDate(when.getDate() + 1); when.setHours(11, 0, 0, 0)
    const local = new Date(when.getTime() - when.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
    const v = await ask({
      title: `Follow up with ${r.name}`, ok: 'Book',
      fields: [
        { name: 'when', label: 'When', type: 'datetime-local', value: local, required: true },
        { name: 'kind', label: 'What', type: 'select', options: [{ value: 'call', label: 'Call' }, { value: 'meeting', label: 'Meeting' }, { value: 'task', label: 'Task' }] },
        { name: 'assignee', label: 'Who', type: 'select', value: me.person?.id ?? '', options: me.people.map(p => ({ value: p.id, label: p.name })) },
        { name: 'note', label: 'Note', placeholder: 'What it is about' },
      ],
    })
    if (!v) return
    sales.addFollowUp({ record_id: r.id, due_at: new Date(v.when).toISOString(), kind: v.kind as 'call', note: v.note.trim(), assignee: v.assignee || null })
      .then(() => { toast('Follow-up booked'); setTab('calendar') }).catch(e => toast(e.message))
  }
  function log(kind: 'note' | 'call') {
    const t = noteText.trim()
    if (!t) return
    setNoteText('')
    sales.note(r.id, kind, t).then(() => toast(kind === 'call' ? 'Call logged' : 'Note saved')).catch(e => toast(e.message))
  }
  const ICON: Record<string, string> = { created: '+', note: '✎', call: '☎', stage: '→', owner: '◐', followup: '◷' }
  const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  const { first, last } = splitName(r.name)

  const tabs: PFTab<LeadTab>[] = [
    { id: 'debts', name: 'Debts', icon: 'money', count: debtCount },
    { id: 'history', name: 'History', icon: 'history', count: activity.length },
    { id: 'notes', name: 'Notes', icon: 'notes', count: notes.length },
    { id: 'docs', name: 'Docs', icon: 'docs', count: 0 },
    { id: 'money', name: 'Money', icon: 'money' },
    { id: 'calendar', name: 'Calendar', icon: 'calendar', count: open.length, bad: open.some(f => new Date(f.due_at) < new Date()) },
  ]

  /* US calling rules: consent first, and only 8 AM to 9 PM where the lead is */
  const rules = callCheck(r)

  return (
    <PersonFile className="lead">
      <PFHeader back={pipe?.name ?? 'Pipeline'} onBack={onClose} name={r.name} recordNo={recordNo(r.record_no)}
        sub={<>{r.program && <>{programName(r.program)}<span aria-hidden="true">·</span></>}{r.state && <>{r.state}<span aria-hidden="true">·</span></>}Owner: {who(r.owner)}{qualification(r.qualification) && <span className={`pfchip${qualification(r.qualification)!.tone ? ` ${qualification(r.qualification)!.tone}` : ' quiet'}`}>{qualification(r.qualification)!.name}</span>}{r.archived && <span className="pfchip quiet">Archived</span>}{rules.reason && <span className="pfchip bad" title={rules.reason}>{!r.consent_calls ? 'Do not call' : 'Outside calling hours'}</span>}{rules.local && <span className="pfchip quiet" title="The lead's local time">{rules.local}</span>}</>}
        actions={<>
          {r.phone && <PFAction icon="phone" href={`tel:${r.phone.replace(/\s+/g, '')}`} disabled={!rules.call} title={rules.reason || undefined}>Call</PFAction>}
          {r.email && <PFAction icon="mail" href={`mailto:${r.email}`} title={`Opens your mail app to ${r.email}`}>Email</PFAction>}
          <PFMore items={[{ label: r.archived ? 'Restore this record' : 'Archive this record', hidden: !editable, onClick: () => save({ archived: !r.archived }) }]} />
        </>} />

      <PFCols side={<>
        <StatusDrop groups={groups} stage={r.stage_id} status={r.status_id} disabled={!editable}
          note={editable ? undefined : 'Only its owner or a supervisor can move this record.'}
          onPick={(s, st) => save({ stage_id: s, status_id: st ?? statuses.filter(x => x.stage_id === s && x.active)[0]?.id ?? null })} />
        <DetailsCard onEdit={editable ? editDetails : undefined} sections={[
          { title: 'Contact', icon: 'person', fields: [
            { label: 'First name', value: first }, { label: 'Last name', value: last },
            { label: 'Email', value: r.email }, { label: 'Phone', value: r.phone ? <PhoneValue phone={r.phone} /> : null },
            { label: 'Phone country', value: phoneCountry(r.phone) ? <CountryValue phone={r.phone} /> : null, hint: 'From the phone code, not nationality' },
            { label: 'Source', value: r.source },
            { label: 'Heard about us via', value: r.heard_via, wide: true },
          ] },
          ...leadSections,
          { title: 'Profile', icon: 'case', fields: [
            { label: 'What they do', value: r.company }, { label: 'Owner', value: r.owner ? who(r.owner) : null },
            { label: 'Value', value: Number(r.value) ? money(Number(r.value)) : null }, { label: 'Added', value: <span className="mono">{when(r.created_at)}</span> },
            ...fields.map(f => ({ label: f.label, value: r.custom?.[f.id] == null ? null : String(r.custom[f.id]) })),
          ] },
        ]} />
        <TimeInStatus spans={spans} />
      </>}>
        <PFTabs tabs={tabs} tab={tab} onTab={setTab} />

        {tab === 'history' && (
          <PFPanel title="History" icon="history">
            {act.isLoading ? <div className="sk sk-card" /> : activity.length ? (
              <ul className="pflist">
                {activity.map(a => (
                  <li key={a.id}><span className="pfmark" aria-hidden="true">{ICON[a.kind]}</span>
                    <div className="pfwhat">{a.body}<small>{who(a.by_person)} · {when(a.at)}</small></div></li>
                ))}
              </ul>
            ) : <p className="bempty">Nothing has happened yet.</p>}
          </PFPanel>
        )}
        {tab === 'notes' && (
          <PFPanel title="Notes" icon="notes">
            <div className="pflogbox">
              <textarea className="input" rows={3} placeholder="What happened? A note, or how the call went" value={noteText} onChange={e => setNoteText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) log('note') }} />
              <div><button className="btn mini" disabled={!noteText.trim()} onClick={() => log('note')}>Add a note</button><button className="btn mini ghost" disabled={!noteText.trim()} onClick={() => log('call')}>Log a call</button></div>
            </div>
            {notes.length ? (
              <ul className="pflist">
                {notes.map(a => <li key={a.id}><span className="pfmark" aria-hidden="true">{ICON[a.kind]}</span>
                  <div className="pfwhat">{a.body}<small>{a.kind === 'call' ? 'Call' : 'Note'} · {who(a.by_person)} · {when(a.at)}</small></div></li>)}
              </ul>
            ) : <p className="bempty">No notes yet.</p>}
          </PFPanel>
        )}
        {tab === 'docs' && (
          <PFPanel title="Docs" icon="docs">
            <p className="bempty">Nothing on file for {r.name.split(' ')[0]} yet.</p>
          </PFPanel>
        )}
        {tab === 'money' && <LeadMoney r={r} valueLabel={`${money(Number(r.value))}${won ? ' · won' : lost ? ' · lost' : ''}`} />}
        {tab === 'debts' && <DebtsPanel r={r} editable={editable} />}
        {tab === 'calendar' && (
          <PFPanel title="Calendar" icon="calendar" actions={<PFAction icon="calendar" onClick={book}>Book a follow-up</PFAction>}>
            {open.length || done.length ? (
              <ul className="pflist">
                {[...open, ...done].map(f => {
                  const late = !f.done && new Date(f.due_at) < new Date()
                  return (
                    <li key={f.id} className={late ? 'late' : ''}>
                      <input type="checkbox" aria-label={f.done ? 'Not done' : 'Done'} checked={f.done} onChange={() => sales.setFollowUpDone(f, !f.done).then(() => toast(f.done ? 'Reopened' : 'Done')).catch(e => toast(e.message))} />
                      <span className="pfwhen">{new Date(f.due_at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                      <div className="pfwhat" style={f.done ? { textDecoration: 'line-through', opacity: .6 } : undefined}>
                        {f.kind === 'meeting' ? 'Meeting' : f.kind === 'task' ? 'Task' : 'Call'}{f.note ? ` · ${f.note}` : ''}
                        <small>{who(f.assignee)}{late ? ' · overdue' : ''}</small>
                      </div>
                    </li>
                  )
                })}
              </ul>
            ) : <p className="bempty">Nothing booked.</p>}
          </PFPanel>
        )}
      </PFCols>
    </PersonFile>
  )
}

/** the record number as it is shown: five digits at least */
const recordNo = (n: number | null | undefined) => (n ? String(n).padStart(5, '0') : null)

/* how long the record has sat in each status, read from its activity: "Added in New lead", then
   "New lead → Contacted · Talking" for a stage move, "Status: Talking" for a status change */
function leadSpans(r: SalesRecord, activity: { kind: string; body: string; at: string }[]) {
  const moves = activity.filter(a => a.kind === 'stage').sort((a, b) => a.at.localeCompare(b.at))
  const created = activity.find(a => a.kind === 'created')
  let stageName = created?.body.replace(/^Added in /, '') ?? ''
  const changes = moves.map(m => {
    const body = m.body.replace(/ \(mass edit\)$/, '')
    if (body.startsWith('Status: ')) { const s = body.slice(8); return { label: s === 'none' ? stageName : s, at: m.at } }
    const to = body.split(' → ')[1] ?? body
    const [st, status] = to.split(' · ')
    stageName = st
    return { label: status || st, at: m.at }
  })
  return spansFrom({ label: created?.body.replace(/^Added in /, '') || 'Added', at: r.created_at }, changes)
}
