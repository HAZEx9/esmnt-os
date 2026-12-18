// Quasar · designed and built by Haze
import { useEffect, useMemo, useState } from 'react'
import { useMe } from '../../lib/auth'
import { useFields, useFollowUps, usePipelines, useRecords, useSales, useStages, useStatuses, useViews, type Condition, type View } from '../../data/pipeline'
import { DEFAULT_COLUMNS, OPS, fieldDefs, matches, needsValue, nextFollowUps, type FieldDef } from '../../domain/salesRules'
import { ask } from '../../components/Ask'
import { toast } from '../../components/Toast'
import { PageSkeleton } from '../../components/Skeleton'
import '../../styles/users.css'
import '../../styles/recruit.css'
import '../../styles/sales.css'

type Draft = Omit<View, 'id' | 'created_by' | 'created_at' | 'sort'> & { id?: string }

/* Sales › Pipeline builder. A saved view picks records by conditions - a field, an operator,
   a value - matched ALL or ANY, and chooses the columns its list shows. The preview runs the
   same matching the Pipeline page uses, on the records you can see. */
export function Builder() {
  const me = useMe()
  const pipelines = usePipelines(), stagesQ = useStages(), statusesQ = useStatuses(), fieldsQ = useFields(), viewsQ = useViews(), fuQ = useFollowUps()
  const [pid, setPid] = useState<string | null>(null)
  const live = (pipelines.data ?? []).filter(p => p.active)
  const p = live.find(x => x.id === pid) ?? live[0]
  const recordsQ = useRecords(p?.id ?? null)
  const sales = useSales()
  const [draft, setDraft] = useState<Draft | null>(null)
  const views = (viewsQ.data ?? []).filter(v => v.pipeline_id === p?.id)
  const defs = useMemo(() => (p ? fieldDefs(p.id, stagesQ.data ?? [], statusesQ.data ?? [], fieldsQ.data ?? [], me.people) : []), [p, stagesQ.data, statusesQ.data, fieldsQ.data, me.people])
  const next = useMemo(() => nextFollowUps(fuQ.data ?? []), [fuQ.data])
  useEffect(() => { setDraft(null) }, [p?.id])

  if (!pipelines.data || !stagesQ.data || !statusesQ.data || !fieldsQ.data || !viewsQ.data || !fuQ.data) return <PageSkeleton />
  if (!p) return <div className="page"><div className="clempty">Create a pipeline in Sales settings first.</div></div>

  const blank = (): Draft => ({ pipeline_id: p.id, name: '', match: 'all', conditions: [{ field: 'stage', op: 'is', value: '' }], columns: [...DEFAULT_COLUMNS], shared: true })
  const edit = (v: View) => setDraft({ id: v.id, pipeline_id: v.pipeline_id, name: v.name, match: v.match, conditions: v.conditions.map(c => ({ ...c })), columns: [...v.columns], shared: v.shared })
  const d = draft
  const set = (patch: Partial<Draft>) => setDraft(x => (x ? { ...x, ...patch } : x))
  const setCond = (i: number, patch: Partial<Condition>) => d && set({ conditions: d.conditions.map((c, j) => (j === i ? { ...c, ...patch } : c)) })
  const preview = d && recordsQ.data ? recordsQ.data.filter(r => !r.archived && matches(r, d, defs, next, me.person?.id ?? null)) : []

  async function save() {
    if (!d) return
    if (!d.name.trim()) { toast('Give the view a name.'); return }
    try { const id = await sales.saveView({ ...d, name: d.name.trim() }); setDraft({ ...d, id }); toast('View saved') } catch (e) { toast((e as Error).message) }
  }
  async function remove() {
    if (!d?.id) { setDraft(null); return }
    if (await ask({ title: `Delete "${d.name}"?`, ok: 'Delete', fields: [] })) { sales.removeView(d.id).catch(e => toast(e.message)); setDraft(null) }
  }

  return (
    <div className="page wide builder">
      <header className="page-head">
        <div><h1>Pipeline builder</h1><p>Saved views: the records that match your conditions, with the columns you choose.</p></div>
      </header>
      <div className="segtabs" role="tablist" aria-label="Pipelines">
        {live.map(x => (
          <button key={x.id} role="tab" aria-selected={x.id === p.id} className={x.id === p.id ? 'on' : ''} onClick={() => setPid(x.id)}>
            <i className="pdot" style={{ background: x.color }} />{x.name}
          </button>
        ))}
      </div>

      <div className="roles">
        <nav className="rolelist" aria-label="Views">
          {views.map(v => (
            <button key={v.id} className={d?.id === v.id ? 'on' : ''} aria-current={d?.id === v.id} onClick={() => edit(v)}>
              <b>{v.name}</b><small>{v.conditions.length} condition{v.conditions.length === 1 ? '' : 's'} · {v.match === 'all' ? 'all' : 'any'}{v.shared ? '' : ' · private'}</small>
            </button>
          ))}
          <button className="addrole" onClick={() => setDraft(blank())}>+ New view</button>
        </nav>

        {d ? (
          <section className="card roleform viewform" aria-label="View">
            <div className="two">
              <label className="field"><span>Name</span><input value={d.name} placeholder="Hot deals" onChange={e => set({ name: e.target.value })} /></label>
              <label className="field"><span>Who sees it</span>
                <select value={d.shared ? 'shared' : 'private'} onChange={e => set({ shared: e.target.value === 'shared' })}>
                  <option value="shared">Everyone on this pipeline</option><option value="private">Only me</option>
                </select></label>
            </div>

            <div className="psec row">
              <h3>Show records that match</h3>
              <div className="seg2" role="group" aria-label="Match">
                <button className={d.match === 'all' ? 'on' : ''} aria-pressed={d.match === 'all'} onClick={() => set({ match: 'all' })}>All of these</button>
                <button className={d.match === 'any' ? 'on' : ''} aria-pressed={d.match === 'any'} onClick={() => set({ match: 'any' })}>Any of these</button>
              </div>
            </div>
            <ol className="conds">
              {d.conditions.map((c, i) => {
                const def = defs.find(x => x.key === c.field) ?? defs[0]
                return (
                  <li key={i} className="cond">
                    <select className="input" aria-label="Field" value={def.key} onChange={e => { const nd = defs.find(x => x.key === e.target.value)!; setCond(i, { field: nd.key, op: OPS[nd.kind][0].op, value: '' }) }}>
                      {defs.map(x => <option key={x.key} value={x.key}>{x.label}</option>)}
                    </select>
                    <select className="input" aria-label="Operator" value={c.op} onChange={e => setCond(i, { op: e.target.value as Condition['op'] })}>
                      {OPS[def.kind].map(o => <option key={o.op} value={o.op}>{o.label}</option>)}
                    </select>
                    {needsValue(c.op) ? <ValueBox def={def} value={c.value} onChange={v => setCond(i, { value: v })} /> : <span className="condpad" />}
                    <button className="iconbtn" aria-label="Remove condition" onClick={() => set({ conditions: d.conditions.filter((_, j) => j !== i) })}>✕</button>
                  </li>
                )
              })}
            </ol>
            <button className="btn mini ghost" onClick={() => set({ conditions: [...d.conditions, { field: 'owner', op: 'is', value: '@me' }] })}>+ Add a condition</button>

            <h3 className="psec">Columns</h3>
            <div className="colpick">
              {defs.filter(x => x.key !== 'name').map(x => (
                <label key={x.key} className="perm compact">
                  <input type="checkbox" checked={d.columns.includes(x.key)} onChange={e => set({ columns: e.target.checked ? [...d.columns, x.key] : d.columns.filter(k => k !== x.key) })} />
                  <span><b>{x.label}</b></span>
                </label>
              ))}
            </div>

            <div className="preview" aria-live="polite">
              <b className="numpop" key={preview.length}>{preview.length}</b> active record{preview.length === 1 ? '' : 's'} match
              {preview.length > 0 && <small>{preview.slice(0, 6).map(r => r.name).join(', ')}{preview.length > 6 ? `, and ${preview.length - 6} more` : ''}</small>}
            </div>
            <div className="rolefoot">
              <button className="btn" onClick={save}>{d.id ? 'Save changes' : 'Save view'}</button>
              <button className="btn ghost" onClick={() => setDraft(null)}>Cancel</button>
              <span style={{ flex: 1 }} />
              <button className="btn mini danger" onClick={remove}>{d.id ? 'Delete view' : 'Discard'}</button>
            </div>
          </section>
        ) : <div className="clempty">Pick a view to edit it, or make a new one.</div>}
      </div>
    </div>
  )
}

/* the value box follows the field: a picker, a number, a date or text */
function ValueBox({ def, value, onChange }: { def: FieldDef; value: string; onChange: (v: string) => void }) {
  if (def.options) return (
    <select className="input" aria-label="Value" value={value} onChange={e => onChange(e.target.value)}>
      <option value="">Choose…</option>{def.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  )
  return <input className="input" aria-label="Value" type={def.kind === 'number' ? 'number' : def.kind === 'date' ? 'date' : 'text'} value={value} onChange={e => onChange(e.target.value)} />
}
