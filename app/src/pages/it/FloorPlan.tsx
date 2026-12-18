// Quasar · designed and built by Haze
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { useMe } from '../../lib/auth'
import { useDeskAdmin, useDesks } from '../../data/desks'
import { LABEL, floorStats, inventoryCsv, stateOf, tally } from '../../domain/floor'
import { toast } from '../../components/Toast'
import { DeskPanel } from './DeskPanel'
import { FloorStatsCard } from './FloorStats'
import planUrl from '../../assets/floorplan.png'
import '../../styles/it.css'
import { PageSkeleton } from '../../components/Skeleton'

const PHONE_PLAN_W = 820   // px: neighbouring desks sit about 3% of the plan apart, so this keeps 24px markers from touching

/* IT › Floor plan. Whoever runs the floor sees every desk coloured by its kit and can open
   one, drag them into place, export the inventory and see how the floor adds up. A rep has
   no business in the inventory: they see who sits where, their own desk in green. */
export function FloorPlan() {
  const me = useMe()
  const q = useDesks()
  const admin = useDeskAdmin()
  const full = me.can.full
  const myId = me.person?.id ?? ''
  const [sel, setSel] = useState<string | null>(null)
  const [adjusting, setAdjusting] = useState(false)
  const [stats, setStats] = useState(false)
  const desks = q.data ?? []
  const desk = desks.find(d => d.id === sel) ?? null
  const name = (id: string) => me.everyone.find(p => p.id === id)?.name ?? id

  /* fit the plan to the room left for it, keeping its proportions */
  const stage = useRef<HTMLDivElement>(null)
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const fit = nat && box.w ? Math.min((box.w - 24) / nat.w, (box.h - 24) / nat.h) : 0
  /* On a phone the whole room would leave desks a few pixels apart; keep them a finger apart
     instead and let the plan scroll, starting from the middle of the floor. */
  const narrow = box.w > 0 && box.w < 760
  const k = nat && narrow ? Math.max(fit, PHONE_PLAN_W / nat.w) : fit
  const size = nat ? { width: nat.w * k, height: nat.h * k } : { width: 0, height: 0 }
  useLayoutEffect(() => {
    const el = stage.current
    if (el && narrow && k) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
  }, [narrow, k])

  useEffect(() => {
    const off = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (stats) setStats(false); else setSel(null)
    }
    document.addEventListener('keydown', off)
    return () => document.removeEventListener('keydown', off)
  }, [stats])

  /* dragging a marker while adjusting; the position is saved when it is let go */
  const plan = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null)
  function onMove(e: PointerEvent) {
    if (!drag || !plan.current) return
    const r = plan.current.getBoundingClientRect()
    const x = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100))
    const y = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100))
    setDrag({ ...drag, x: +x.toFixed(2), y: +y.toFixed(2) })
  }
  function onUp() {
    if (!drag) return
    const d = desks.find(x => x.id === drag.id)
    if (d && (d.x !== drag.x || d.y !== drag.y)) admin.update(d, { x: drag.x, y: drag.y }).catch(e => toast(e.message))
    setDrag(null)
  }

  function exportCsv() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([inventoryCsv(desks, name)], { type: 'text/csv' }))
    a.download = 'quasar-floor-inventory.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    toast(`Exported ${desks.length} desks`)
  }

  const mine = desks.filter(d => d.agent_id === myId)
  const shown = full ? desks : desks.filter(d => d.agent_id)
  const c = tally(desks)

  return (
    <div className={`floor${desk ? ' docked' : ''}`}>
      <div className="subbar">
        <div className="tally">
          {full ? <>
            <span><i style={{ background: 'var(--ok)' }} /><b>{c.ok}</b> ready</span>
            <span><i style={{ background: 'var(--miss)' }} /><b>{c.miss}</b> missing</span>
            <span><i style={{ background: 'var(--bad)' }} /><b>{c.bad}</b> faulty</span>
            <span><i style={{ background: 'var(--new)' }} /><b>{c.new}</b> to check</span>
          </> : <>
            {mine.length
              ? <span><i style={{ background: 'var(--ok)' }} /><b>{mine.map(d => d.name).join(', ')}</b> yours</span>
              : <span>No desk assigned to you yet</span>}
            <span><i style={{ background: 'var(--new)' }} /><b>{Math.max(0, shown.length - mine.length)}</b> colleagues seated</span>
          </>}
        </div>
        <span className="sub">{full ? `${desks.length} desks mapped` : 'Who sits where'}</span>
        {full && <>
          <button className="btn ghost" onClick={() => setStats(true)}>Analytics</button>
          <button className={`btn${adjusting ? '' : ' ghost'}`} onClick={() => { setAdjusting(a => !a); setSel(null) }}>{adjusting ? 'Done' : 'Adjust'}</button>
          <button className="btn ghost" onClick={exportCsv}>Export</button>
        </>}
      </div>

      <div className={`fstage${adjusting ? ' adjusting' : ''}`} ref={stage} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        {q.isLoading && <PageSkeleton />}
        <div className="planwrap" ref={plan} style={{ ...size, visibility: k ? 'visible' : 'hidden' }}>
          <img src={planUrl} alt="The sales floor" draggable={false} style={size}
            onLoad={e => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} />
          <div className="markers">
            {shown.map(d => {
              const at = drag?.id === d.id ? drag : d
              const own = d.agent_id === myId
              const cls = full ? `marker s-${stateOf(d)}${sel === d.id ? ' sel' : ''}${adjusting ? ' grab' : ''}` : `marker ${own ? 'mine' : 'peer'}`
              const label = full ? `${d.name}, ${LABEL[stateOf(d)]}` : own ? `Your desk, ${d.name}` : `${name(d.agent_id!)} at ${d.name}`
              const title = full ? d.name + (d.agent_id ? ` — ${name(d.agent_id)}` : '') : own ? `Your desk - ${d.name}` : `${name(d.agent_id!)} - ${d.name}`
              return (
                <button key={d.id} className={cls} style={{ left: `${at.x}%`, top: `${at.y}%` }} aria-label={label} title={title}
                  onPointerDown={e => {
                    if (!adjusting || !full) return
                    e.preventDefault(); (e.target as HTMLElement).setPointerCapture?.(e.pointerId)
                    setDrag({ id: d.id, x: d.x, y: d.y })
                  }}
                  onClick={() => { if (full && !adjusting) setSel(d.id) }} />
              )
            })}
          </div>
        </div>
        {adjusting && <div className="mode">Drag a desk to move it</div>}
      </div>

      {desk && full && <DeskPanel desk={desk} onClose={() => setSel(null)} />}
      {stats && <FloorStatsCard stats={floorStats(desks)} onClose={() => setStats(false)} />}
    </div>
  )
}

