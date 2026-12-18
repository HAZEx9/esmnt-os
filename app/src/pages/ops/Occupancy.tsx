// Quasar · designed and built by Haze
import { useTimeCtx } from '../../data/time'
import { Avatar } from '../../components/Avatar'
import { seatOf, useDesks } from '../../data/desks'
import { BREAKS, BREAK_ALLOWANCE, FLOOR_OUT_MAX, awayDef, breakDef } from '../../domain/constants'
import { activeDate, breakWindow, breaksTaken, dayCalc, entry, onAwayNow, onBreakNow, suspendedOn } from '../../domain/time'
import floorplan from '../../assets/floorplan.png'
import '../../styles/ops.css'

/* Operations › Occupancy: who is off the floor and who is on it, and where they sit. */
export function Occupancy() {
  const { ctx, isLoading, error } = useTimeCtx()
  const desks = useDesks().data ?? []
  if (error) return <div className="page"><div className="card">Could not load the floor: {(error as Error).message}</div></div>
  if (isLoading || !ctx) return <div className="page muted">Loading the floor…</div>

  const out = onBreakNow(ctx), away = onAwayNow(ctx)
  const busy = new Set([...out.map(x => x.pid), ...away.map(x => x.pid)])
  const onFloor = ctx.people.filter(p => {
    if (busy.has(p.id)) return false
    const d = activeDate(ctx, p.id), c = dayCalc(ctx, p.id, d)
    return c.clock_in && !c.clock_out && !c.leave && !suspendedOn(ctx, p.id, d)
  })
  const full = out.length >= FLOOR_OUT_MAX
  const name = (pid: string) => ctx.people.find(p => p.id === pid)?.name ?? pid

  /* the floor itself, so you can see where somebody actually is */
  const stateOf = (pid: string): { st: string; col?: string; what: string } => {
    const o = out.find(x => x.pid === pid)
    if (o) { const bd = breakDef(o.which); return { st: 'out', col: bd.c, what: `on ${bd.name}` } }
    const a = away.find(x => x.pid === pid)
    if (a) return { st: 'away', what: `in ${awayDef(a.kind).name.toLowerCase()}` }
    const c = dayCalc(ctx, pid, activeDate(ctx, pid))
    if (c.clock_in && !c.clock_out && !c.leave) return { st: 'free', what: 'at the desk' }
    return { st: 'off', what: 'not clocked in' }
  }

  return (
    <div className="page wide">
      <div className="tbar">
        <div className="tdayhead"><b>{out.length} of {FLOOR_OUT_MAX} off the floor</b>
          <small>{full ? 'Nobody else can go until one of them is back.' : `${FLOOR_OUT_MAX - out.length} more can take a break right now.`}</small></div>
        <div className="tchips">
          <span className={`chip ${full ? 'bad' : 'good'}`}>Off the floor <b>{out.length} of {FLOOR_OUT_MAX}</b></span>
          <span className="chip">On the floor <b>{onFloor.length}</b></span>
          {away.length > 0 && <span className="chip">Training or meeting <b>{away.length}</b></span>}
        </div>
      </div>
      <div className="occgrid">
        <div>
          <h3 className="occh">Off the floor</h3>
          <div className="warnbar">Running a break under another agent&rsquo;s name is a <b>written warning</b>.</div>
          {out.length ? out.map(x => {
            const bd = breakDef(x.which), over = x.mins > bd.mins, seat = seatOf(desks, x.pid)
            return (
              <div key={x.pid} className={`occrow ${over ? 'over' : 'out'}`} style={{ ['--bc' as string]: bd.c }}>
                <span className="avring" style={{ ['--ring' as string]: bd.c }}><Avatar id={x.pid} name={name(x.pid)} size={30} /></span>
                <span className="who"><b>{name(x.pid)}</b>
                  <small><span className="brkdot" style={{ background: bd.c }} /> {seat ? <span className="desk">{seat}</span> : 'No desk'} · {bd.name} · {over ? `${x.mins - bd.mins}m over the ${bd.mins}m` : `${bd.mins - x.mins}m left`}</small></span>
                <span className="amt2">{x.mins}m</span>
              </div>
            )
          }) : <p className="occempty">Everyone is on the floor.</p>}
          {away.length > 0 && <>
            <h3 className="occh" style={{ marginTop: 14 }}>Training or a meeting</h3>
            {away.map(x => {
              const seat = seatOf(desks, x.pid)
              return (
                <div key={x.pid} className="occrow awayrow">
                  <Avatar id={x.pid} name={name(x.pid)} size={30} />
                  <span className="who"><b>{name(x.pid)}</b>
                    <small><span className="brkdot sq" /> {seat && <><span className="desk">{seat}</span> · </>}{awayDef(x.kind).name} · paid, set by a supervisor</small></span>
                  <span className="amt2">{x.mins}m</span>
                </div>
              )
            })}
          </>}
        </div>
        <div>
          <h3 className="occh">On the floor</h3>
          {onFloor.length ? onFloor.map(p => {
            const e = entry(ctx, p.id, activeDate(ctx, p.id)), taken = breaksTaken(e, ctx.now) ?? 0
            const w = breakWindow(ctx, p.id, 'b1'), seat = seatOf(desks, p.id)
            return (
              <div key={p.id} className="occrow">
                <Avatar id={p.id} name={p.name} size={30} />
                <span className="who"><b>{p.name}</b>
                  <small>{seat ? <span className="desk">{seat}</span> : 'No desk'} · {taken} of {BREAK_ALLOWANCE}m used{w.ok ? '' : ' · cannot break yet'}</small></span>
                <span className="amt2">{Math.max(0, BREAK_ALLOWANCE - taken)}m</span>
              </div>
            )
          }) : <p className="occempty">Nobody is clocked in.</p>}
        </div>
      </div>
      <h3 className="occh" style={{ marginTop: 20 }}>Where everyone is</h3>
      <div className="occmap">
        <img alt="Floor plan" src={floorplan} />
        {desks.filter(d => d.agent_id).map(d => {
          const s = stateOf(d.agent_id!)
          return <span key={d.id} className={`occdot ${s.st}`} style={{ left: `${d.x}%`, top: `${d.y}%`, ...(s.col ? { background: s.col } : {}) }}
            title={`${name(d.agent_id!)} - ${d.name} - ${s.what}`} />
        })}
      </div>
      <div className="occkey">
        <span><i style={{ background: 'var(--ok)' }} />At the desk</span>
        {BREAKS.map(b => <span key={b.id}><i style={{ background: b.c }} />{b.name}</span>)}
        <span><i className="sq" style={{ background: 'var(--text)' }} />Training or meeting</span>
        <span><i style={{ background: 'var(--new)' }} />Not clocked in</span>
      </div>
      <p className="tnote">At most <b>{FLOOR_OUT_MAX}</b> people off the floor at once, and in the first two hours only the RR is available - the rest open up after that, and nothing in the last two hours. {BREAKS.map(b => `${b.name} ${b.mins}m`).join(', ')} &mdash; {BREAK_ALLOWANCE} minutes in total, unpaid, and only what is actually taken comes off.</p>
    </div>
  )
}
