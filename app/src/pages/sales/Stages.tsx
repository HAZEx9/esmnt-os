// Quasar · designed and built by Haze
import { useState } from 'react'
import { usePipelines, useSales, useStages, useStatuses, type Stage, type Status } from '../../data/pipeline'
import { toast } from '../../components/Toast'
import { PageSkeleton } from '../../components/Skeleton'
import '../../styles/recruit.css'
import '../../styles/sales.css'

/* Sales › Stages & statuses. A pipeline's stages in order, each with its colour and its
   statuses; a closing stage can count as won or lost. Retired, never deleted: records may
   still stand in them. */
export function Stages() {
  const pipelines = usePipelines(), stagesQ = useStages(), statusesQ = useStatuses()
  const sales = useSales()
  const [pid, setPid] = useState<string | null>(null)
  const [newStage, setNewStage] = useState('')
  if (!pipelines.data || !stagesQ.data || !statusesQ.data) return <PageSkeleton />
  const live = pipelines.data.filter(p => p.active)
  const p = live.find(x => x.id === pid) ?? live[0]
  if (!p) return <div className="page"><div className="clempty">Create a pipeline in Sales settings first.</div></div>
  const all = stagesQ.data.filter(s => s.pipeline_id === p.id)
  const active = all.filter(s => s.active), retired = all.filter(s => !s.active)
  const run = (x: Promise<unknown>) => x.catch(e => toast((e as Error).message))

  async function addStage() {
    const n = newStage.trim(); if (!n) return
    setNewStage('')
    run(sales.addStage(p!.id, n, '#8B8F99').then(id => sales.addStatus(id, 'New')))
  }

  return (
    <div className="page wide stagespage">
      <header className="page-head">
        <div><h1>Stages &amp; statuses</h1><p>The steps a record moves through, and the statuses inside each one.</p></div>
      </header>
      <div className="segtabs" role="tablist" aria-label="Pipelines">
        {live.map(x => (
          <button key={x.id} role="tab" aria-selected={x.id === p.id} className={x.id === p.id ? 'on' : ''} onClick={() => setPid(x.id)}>
            <i className="pdot" style={{ background: x.color }} />{x.name}
          </button>
        ))}
      </div>

      <ol className="stagelist tlist">
        {active.map((s, i) => (
          <StageCard key={s.id} s={s} statuses={statusesQ.data!.filter(x => x.stage_id === s.id)}
            up={i > 0 ? () => run(sales.swap('sales_stages', s, active[i - 1])) : undefined}
            down={i < active.length - 1 ? () => run(sales.swap('sales_stages', s, active[i + 1])) : undefined} />
        ))}
      </ol>
      <div className="addrow">
        <input className="input" placeholder="New stage name" value={newStage} onChange={e => setNewStage(e.target.value)} onKeyDown={e => e.key === 'Enter' && addStage()} aria-label="New stage name" />
        <button className="btn" disabled={!newStage.trim()} onClick={addStage}>Add stage</button>
      </div>

      {retired.length > 0 && (
        <details className="retired">
          <summary>{retired.length} retired</summary>
          <ul>{retired.map(s => <li key={s.id}><span>{s.name}</span><button className="satbtn" onClick={() => run(sales.updateStage(s.id, { active: true }))}>Bring back</button></li>)}</ul>
        </details>
      )}
    </div>
  )
}

function StageCard({ s, statuses, up, down }: { s: Stage; statuses: Status[]; up?: () => void; down?: () => void }) {
  const sales = useSales()
  const [name, setName] = useState<string | null>(null)
  const [newStatus, setNewStatus] = useState('')
  const run = (x: Promise<unknown>) => x.catch(e => toast((e as Error).message))
  const live = statuses.filter(x => x.active), gone = statuses.filter(x => !x.active)
  const addStatus = () => { const n = newStatus.trim(); if (!n) return; setNewStatus(''); run(sales.addStatus(s.id, n)) }

  return (
    <li className="stagecard" style={{ ['--sc' as string]: s.color }}>
      <div className="sthead">
        <input type="color" className="swatch" value={s.color} aria-label={`Colour of ${s.name}`} onChange={e => run(sales.updateStage(s.id, { color: e.target.value }))} />
        <input className="input stname" value={name ?? s.name} aria-label="Stage name" onChange={e => setName(e.target.value)}
          onBlur={() => { if (name?.trim() && name !== s.name) run(sales.updateStage(s.id, { name: name.trim() })); setName(null) }} />
        <select className="input" aria-label="Closing stage" value={s.outcome ?? ''} onChange={e => run(sales.updateStage(s.id, { outcome: (e.target.value || null) as Stage['outcome'] }))}>
          <option value="">Open stage</option><option value="won">Closes as won</option><option value="lost">Closes as lost</option>
        </select>
        <div className="qctl">
          <button className="iconbtn" aria-label="Move up" disabled={!up} onClick={up}>↑</button>
          <button className="iconbtn" aria-label="Move down" disabled={!down} onClick={down}>↓</button>
          <button className="satbtn" onClick={() => run(sales.updateStage(s.id, { active: false })).then(() => toast(`${s.name} retired`))}>Retire</button>
        </div>
      </div>
      <ul className="stlist">
        {live.map((x, i) => (
          <StatusRow key={x.id} x={x}
            up={i > 0 ? () => run(sales.swap('sales_statuses', x, live[i - 1])) : undefined}
            down={i < live.length - 1 ? () => run(sales.swap('sales_statuses', x, live[i + 1])) : undefined} />
        ))}
        <li className="staddrow">
          <input className="input" placeholder="Add a status" value={newStatus} aria-label={`New status in ${s.name}`} onChange={e => setNewStatus(e.target.value)} onKeyDown={e => e.key === 'Enter' && addStatus()} />
          <button className="btn mini ghost" disabled={!newStatus.trim()} onClick={addStatus}>Add</button>
        </li>
      </ul>
      {gone.length > 0 && <p className="muted gone">Retired: {gone.map((x, i) => <span key={x.id}>{i > 0 && ', '}<button className="linkbtn" onClick={() => run(sales.updateStatus(x.id, { active: true }))}>{x.name}</button></span>)}</p>}
    </li>
  )
}

function StatusRow({ x, up, down }: { x: Status; up?: () => void; down?: () => void }) {
  const sales = useSales()
  const [name, setName] = useState<string | null>(null)
  return (
    <li className="strow">
      <input className="input" value={name ?? x.name} aria-label="Status name" onChange={e => setName(e.target.value)}
        onBlur={() => { if (name?.trim() && name !== x.name) sales.updateStatus(x.id, { name: name.trim() }).catch(e => toast(e.message)); setName(null) }} />
      <button className="iconbtn" aria-label="Move up" disabled={!up} onClick={up}>↑</button>
      <button className="iconbtn" aria-label="Move down" disabled={!down} onClick={down}>↓</button>
      <button className="iconbtn" aria-label={`Retire ${x.name}`} onClick={() => sales.updateStatus(x.id, { active: false }).catch(e => toast(e.message))}>✕</button>
    </li>
  )
}
