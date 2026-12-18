// Quasar · designed and built by Haze
import type { ReactNode } from 'react'
import { ITEMS, type FloorStats } from '../../domain/floor'

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0)

/* How the floor adds up: desks by state, each kind of kit across the floor, and what stands out. */
export function FloorStatsCard({ stats: s, onClose }: { stats: FloorStats; onClose: () => void }) {
  const notes: ReactNode[] = []
  if (!s.checked) {
    notes.push('Nothing checked yet. Open a desk and set each item to build a picture of the floor.')
  } else {
    notes.push(<><b>{s.checked} of {s.total}</b> desks checked <em>({pct(s.checked, s.total)}%)</em></>)
    notes.push(s.worst
      ? <><b>{s.worst}</b> is the biggest problem — {s.per[s.worst].bad} faulty, {s.per[s.worst].miss} missing</>
      : 'No faults reported on any checked desk')
    if (s.attention.length) {
      const names = s.attention.slice(0, 4).map(d => d.name).join(', ')
      notes.push(<><b>{s.attention.length} desks need attention</b> <em>— {names}{s.attention.length > 4 ? ` and ${s.attention.length - 4} more` : ''}</em></>)
    }
    notes.push(<><b>{s.tagged}</b> of {s.totalItems} asset tags recorded <em>({pct(s.tagged, s.totalItems)}%)</em></>)
  }
  if (s.unassigned) notes.push(<><b>{s.unassigned}</b> desks have nobody assigned</>)

  const seg = (n: number, of: number, color: string) => n ? <i style={{ width: `${(n / of) * 100}%`, background: color }} /> : null
  return (
    <div className="fmodal">
      <div className="panelscrim" onClick={onClose} />
      <div className="fcard" role="dialog" aria-label="Floor analytics">
        <div className="chead"><h2>Floor analytics</h2><button className="close" aria-label="Close" onClick={onClose}>✕</button></div>
        <div className="cbody">
          <div className="figs">
            <div className="fig f-ok"><b>{s.desks.ok}</b><span>Ready</span></div>
            <div className="fig f-miss"><b>{s.desks.miss}</b><span>Missing</span></div>
            <div className="fig f-bad"><b>{s.desks.bad}</b><span>Faulty</span></div>
            <div className="fig f-new"><b>{s.desks.new}</b><span>To check</span></div>
          </div>
          <p className="shead">Equipment across {s.total} desks</p>
          {ITEMS.filter(k => s.per[k].of).map(k => {
            const p = s.per[k], bad = p.bad + p.miss
            return (
              <div key={k} className="brow">
                <span className="lbl">{k}</span>
                <span className="track">{seg(p.ok, p.of, 'var(--ok)')}{seg(p.miss, p.of, 'var(--miss)')}{seg(p.bad, p.of, 'var(--bad)')}{seg(p.new, p.of, 'var(--new)')}</span>
                <span className="num">{bad || '—'}</span>
              </div>
            )
          })}
          <p className="shead">What stands out</p>
          {notes.map((n, i) => <div key={i} className="insight"><i /><span>{n}</span></div>)}
        </div>
      </div>
    </div>
  )
}
