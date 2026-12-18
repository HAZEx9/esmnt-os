// ESMNT OS · built on Quasar by Haze
import { useNavigate } from 'react-router'
import { usePipelines, useRecords, useStages } from '../../data/pipeline'
import { money } from '../../domain/money'

/* deal values are in the sales currency, as on the Pipeline page, not the products' dollars */
const cash = (n: number) => money(Math.round(n)).replace(/\.00(?= |$)/, '')
import { Empty, Kpi, dateText, useNames } from './parts'

/* A product's own sales pipeline, at a glance: deals in each stage, what is open and what was
   won, and the newest deals. The work itself happens on the Pipeline page. */
export function ProductSales({ productId }: { productId: string }) {
  const nav = useNavigate()
  const names = useNames()
  const pipe = (usePipelines().data ?? []).find(p => p.product_id === productId && p.active)
  const stages = (useStages().data ?? []).filter(s => s.pipeline_id === pipe?.id && s.active).sort((a, b) => a.sort - b.sort)
  const records = (useRecords(pipe?.id ?? null).data ?? []).filter(r => !r.archived)
  if (!pipe) return <Empty>This product's pipeline is hidden from you. Join its team to work it, or ask someone who runs the floor.</Empty>

  const outcome = (id: string) => stages.find(s => s.id === id)?.outcome ?? null
  const open = records.filter(r => !outcome(r.stage_id)), won = records.filter(r => outcome(r.stage_id) === 'won'), lost = records.filter(r => outcome(r.stage_id) === 'lost')
  const sum = (l: typeof records) => l.reduce((n, r) => n + Number(r.value || 0), 0)
  const most = Math.max(1, ...stages.map(s => records.filter(r => r.stage_id === s.id).length))
  const closed = won.length + lost.length

  return (
    <div>
      <div className="crmbar">
        <span className="muted" style={{ flex: 1 }}>Deals for {names.product(productId)?.name} live in their own pipeline, shown only to its team and whoever runs the floor.</span>
        <button className="btn" onClick={() => nav(`/sales/pipeline?p=${encodeURIComponent(pipe.id)}`)}>Open pipeline</button>
      </div>
      <div className="pkpis">
        <Kpi label="Open deals" value={String(open.length)} sub={`${cash(sum(open))} in play`} />
        <Kpi label="Won" value={cash(sum(won))} sub={`${won.length} deal${won.length === 1 ? '' : 's'}`} tone={won.length ? 'good' : undefined} />
        <Kpi label="Win rate" value={closed ? `${Math.round((won.length / closed) * 100)}%` : '–'} sub={closed ? `${won.length} of ${closed} closed` : 'Nothing closed yet'} />
      </div>
      <div className="pcols">
        <section className="psect">
          <h2>By stage</h2>
          <div className="prbars">
            {stages.map(s => {
              const here = records.filter(r => r.stage_id === s.id)
              return (
                <div key={s.id} className="prbar">
                  <span>{s.name} <small className="muted">{here.length}</small></span>
                  <span className="track"><i style={{ width: `${(here.length / most) * 100}%`, background: s.color }} /></span>
                  <b>{cash(sum(here))}</b>
                </div>
              )
            })}
          </div>
        </section>
        <section className="psect">
          <h2>Newest deals</h2>
          {records.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 8).map(r => (
            <button key={r.id} className="pdeal" onClick={() => nav(`/sales/pipeline?p=${encodeURIComponent(pipe.id)}&open=${r.id}`)}>
              <span><b>{r.company || r.name}</b><small className="muted">{r.name} · {names.person(r.owner)} · {dateText(r.created_at)}</small></span>
              <i className="crmdot" style={{ background: stages.find(s => s.id === r.stage_id)?.color }} />
              <small>{stages.find(s => s.id === r.stage_id)?.name}</small>
              <b className="pmono">{cash(Number(r.value || 0))}</b>
            </button>
          ))}
          {!records.length && <p className="muted" style={{ margin: 0 }}>No deals yet.</p>}
        </section>
      </div>
    </div>
  )
}
