// Quasar · designed and built by Haze
import { useState } from 'react'
import { useMe } from '../../lib/auth'
import { useProducts } from '../../data/products'
import { useFields, usePipelines, useSales, type Field, type FieldType, type Pipeline } from '../../data/pipeline'
import { ask } from '../../components/Ask'
import { toast } from '../../components/Toast'
import { PageSkeleton } from '../../components/Skeleton'
import '../../styles/users.css'
import '../../styles/recruit.css'
import '../../styles/sales.css'

const TYPES: { id: FieldType; name: string }[] = [{ id: 'text', name: 'Text' }, { id: 'number', name: 'Number' }, { id: 'date', name: 'Date' }, { id: 'select', name: 'Dropdown' }]

/* Sales › Sales settings: the pipelines (name, colour, who can see each) and the custom fields
   records carry. Stages and statuses have their own page, and so do saved views. */
export function SalesSettings() {
  const pipelines = usePipelines(), fields = useFields()
  const [tab, setTab] = useState<'pipelines' | 'fields'>('pipelines')
  if (!pipelines.data || !fields.data) return <PageSkeleton />
  return (
    <div className="page wide salesset">
      <header className="page-head">
        <div><h1>Sales settings</h1><p>Pipelines and who sees them, and the extra fields your records carry.</p></div>
      </header>
      <div className="segtabs" role="tablist" aria-label="Settings">
        <button role="tab" aria-selected={tab === 'pipelines'} className={tab === 'pipelines' ? 'on' : ''} onClick={() => setTab('pipelines')}>Pipelines <span className="segn">{pipelines.data.filter(p => p.active).length}</span></button>
        <button role="tab" aria-selected={tab === 'fields'} className={tab === 'fields' ? 'on' : ''} onClick={() => setTab('fields')}>Custom fields <span className="segn">{fields.data.filter(f => f.active).length}</span></button>
      </div>
      {tab === 'pipelines' ? <Pipelines list={pipelines.data} /> : <Fields list={fields.data} pipelines={pipelines.data} />}
    </div>
  )
}

/* ------------------------------------------------------------------ pipelines */
function Pipelines({ list }: { list: Pipeline[] }) {
  const sales = useSales()
  const run = (x: Promise<unknown>) => x.catch(e => toast((e as Error).message))
  async function add() {
    const v = await ask({ title: 'New pipeline', ok: 'Create', intro: 'It starts with New, Won and Lost stages; shape it in Stages & statuses.',
      fields: [{ name: 'name', label: 'Name', required: true, placeholder: 'Enterprise deals' }] })
    if (v) run(sales.addPipeline(v.name.trim(), '#2F6BFF').then(() => toast('Pipeline created')))
  }
  const active = list.filter(p => p.active), retired = list.filter(p => !p.active)
  return (
    <>
      <ol className="pipelist tlist">{active.map(p => <PipelineCard key={p.id} p={p} />)}</ol>
      <button className="btn" onClick={add}>New pipeline</button>
      {retired.length > 0 && (
        <details className="retired">
          <summary>{retired.length} retired</summary>
          <ul>{retired.map(p => <li key={p.id}><span>{p.name}</span><button className="satbtn" onClick={() => run(sales.updatePipeline(p.id, { active: true }))}>Bring back</button></li>)}</ul>
        </details>
      )}
    </>
  )
}

function PipelineCard({ p }: { p: Pipeline }) {
  const me = useMe()
  const sales = useSales()
  const products = useProducts().data ?? []
  const taken = new Set((usePipelines().data ?? []).filter(x => x.active && x.product_id).map(x => x.product_id!))
  const [name, setName] = useState<string | null>(null)
  const run = (x: Promise<unknown>) => x.catch(e => toast((e as Error).message))
  const toggle = (id: string, on: boolean) => run(sales.updatePipeline(p.id, { viewers: on ? [...p.viewers, id] : p.viewers.filter(x => x !== id) }))
  return (
    <li className="card pipecard">
      <div className="sthead">
        <input type="color" className="swatch" value={p.color} aria-label={`Colour of ${p.name}`} onChange={e => run(sales.updatePipeline(p.id, { color: e.target.value }))} />
        <input className="input stname" value={name ?? p.name} aria-label="Pipeline name" onChange={e => setName(e.target.value)}
          onBlur={() => { if (name?.trim() && name !== p.name) run(sales.updatePipeline(p.id, { name: name.trim() })); setName(null) }} />
        <select className="input" aria-label="Who sees it" value={p.visibility} onChange={e => run(sales.updatePipeline(p.id, { visibility: e.target.value as Pipeline['visibility'] }))}>
          <option value="everyone">Everyone sees it</option><option value="chosen">Only chosen people</option>
        </select>
        <select className="input" aria-label="Which product it sells" value={p.product_id ?? ''} onChange={e => run(sales.updatePipeline(p.id, { product_id: e.target.value || null }))}>
          <option value="">ESMNT (no product)</option>
          {products.map(x => <option key={x.id} value={x.id} disabled={x.id !== p.product_id && taken.has(x.id)}>{x.name}</option>)}
        </select>
        <button className="satbtn" onClick={() => run(sales.updatePipeline(p.id, { active: false }).then(() => toast(`${p.name} retired`)))}>Retire</button>
      </div>
      {p.visibility === 'chosen' && (
        <div className="viewers">
          <p className="muted">Supervisors and payroll always see every pipeline{p.product_id ? `, and so does the ${products.find(x => x.id === p.product_id)?.name ?? ''} team` : ''}. Choose who else does:</p>
          <div className="colpick">
            {me.people.map(x => (
              <label key={x.id} className="perm compact">
                <input type="checkbox" checked={p.viewers.includes(x.id)} onChange={e => toggle(x.id, e.target.checked)} />
                <span><b>{x.name}</b></span>
              </label>
            ))}
          </div>
          {p.viewers.length === 0 && <p className="tnote">Nobody chosen yet, so only supervisors and payroll{p.product_id ? ' and the product team' : ''} see it.</p>}
        </div>
      )}
    </li>
  )
}

/* ------------------------------------------------------------------ custom fields */
function Fields({ list, pipelines }: { list: Field[]; pipelines: Pipeline[] }) {
  const sales = useSales()
  const run = (x: Promise<unknown>) => x.catch(e => toast((e as Error).message))
  const active = list.filter(f => f.active), retired = list.filter(f => !f.active)
  async function add() {
    const v = await ask({
      title: 'New field', ok: 'Add',
      fields: [
        { name: 'label', label: 'Label', required: true, placeholder: 'Contract length' },
        { name: 'type', label: 'Type', type: 'select', options: TYPES.map(t => ({ value: t.id, label: t.name })) },
        { name: 'options', label: 'Choices (dropdowns only, comma separated)', placeholder: '6 months, 12 months, 24 months' },
        { name: 'pipeline', label: 'On', type: 'select', options: [{ value: '', label: 'Every pipeline' }, ...pipelines.filter(p => p.active).map(p => ({ value: p.id, label: p.name }))] },
      ],
      validate: v => (v.type === 'select' && !v.options.trim() ? 'A dropdown needs at least one choice.' : ''),
    })
    if (!v) return
    run(sales.addField({ label: v.label.trim(), type: v.type as FieldType, options: v.type === 'select' ? v.options.split(',').map(s => s.trim()).filter(Boolean) : [], pipeline_id: v.pipeline || null }).then(() => toast('Field added')))
  }
  return (
    <>
      <ol className="fieldlist tlist">
        {active.map((f, i) => <FieldRow key={f.id} f={f} pipelines={pipelines}
          up={i > 0 ? () => run(sales.swap('sales_fields', f, active[i - 1])) : undefined}
          down={i < active.length - 1 ? () => run(sales.swap('sales_fields', f, active[i + 1])) : undefined} />)}
        {!active.length && <p className="bempty">No custom fields yet.</p>}
      </ol>
      <button className="btn" onClick={add}>New field</button>
      {retired.length > 0 && (
        <details className="retired">
          <summary>{retired.length} retired</summary>
          <ul>{retired.map(f => <li key={f.id}><span>{f.label}</span><button className="satbtn" onClick={() => run(sales.updateField(f.id, { active: true }))}>Bring back</button></li>)}</ul>
        </details>
      )}
    </>
  )
}

function FieldRow({ f, pipelines, up, down }: { f: Field; pipelines: Pipeline[]; up?: () => void; down?: () => void }) {
  const sales = useSales()
  const [label, setLabel] = useState<string | null>(null)
  const [opts, setOpts] = useState<string | null>(null)
  const run = (x: Promise<unknown>) => x.catch(e => toast((e as Error).message))
  return (
    <li className="card fieldrow">
      <div className="sthead">
        <input className="input stname" value={label ?? f.label} aria-label="Field label" onChange={e => setLabel(e.target.value)}
          onBlur={() => { if (label?.trim() && label !== f.label) run(sales.updateField(f.id, { label: label.trim() })); setLabel(null) }} />
        <span className="ftype">{TYPES.find(t => t.id === f.type)?.name}</span>
        <select className="input" aria-label="On which pipeline" value={f.pipeline_id ?? ''} onChange={e => run(sales.updateField(f.id, { pipeline_id: e.target.value || null }))}>
          <option value="">Every pipeline</option>{pipelines.filter(p => p.active).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <div className="qctl">
          <button className="iconbtn" aria-label="Move up" disabled={!up} onClick={up}>↑</button>
          <button className="iconbtn" aria-label="Move down" disabled={!down} onClick={down}>↓</button>
          <button className="satbtn" onClick={() => run(sales.updateField(f.id, { active: false }))}>Retire</button>
        </div>
      </div>
      {f.type === 'select' && (
        <label className="field"><span>Choices, comma separated</span>
          <input value={opts ?? f.options.join(', ')} onChange={e => setOpts(e.target.value)}
            onBlur={() => { if (opts !== null) run(sales.updateField(f.id, { options: opts.split(',').map(s => s.trim()).filter(Boolean) })); setOpts(null) }} />
        </label>
      )}
    </li>
  )
}
