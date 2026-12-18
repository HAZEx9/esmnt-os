// Quasar · designed and built by Haze
import { useEffect, useRef, useState } from 'react'
import { useMe } from '../../lib/auth'
import { useClock, useTimeCtx } from '../../data/time'
import { dayCalc, runningBreak, shiftState, stretchMins, suspendedOn, workedSoFar } from '../../domain/time'
import { breakDef } from '../../domain/constants'
import { dur } from '../../domain/dates'
import { Icon } from '../../components/Icon'
import { BreakButtons, ClockButton, Flash, ClockOutButton, StatePill, activeEntry } from './TimeBits'
import '../../styles/ops.css'   // the bar is on every page, not only the Operations ones

/* Your own clock, wherever you are in the app, as one small panel: where you are, your
   times, a Breaks menu, and the button that clocks you in or out. Built from the same rules
   as your row on Today. */
export function ClockBar() {
  const me = useMe()
  const { ctx } = useTimeCtx()
  const clock = useClock()
  const [menu, setMenu] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  /* the Breaks menu closes on a click elsewhere or Esc */
  useEffect(() => {
    if (!menu) return
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setMenu(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false) }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) }
  }, [menu])

  const pid = me.person?.id
  if (!ctx || !pid) return null
  const { d, e } = activeEntry(ctx, pid)
  const c = dayCalc(ctx, pid, d)
  const st = shiftState(ctx, pid, d, c, e)
  const onShift = !!c.clock_in && !c.clock_out
  const canClock = !c.leave && !suspendedOn(ctx, pid, d)
  const running = runningBreak(e)
  const worked = dur(workedSoFar(ctx, c))

  return (
    <div className="clockbar" ref={box}>
      {/* not clocked in yet: the button says it all. The panel shows once you are in, or to say why you cannot be */}
      {(c.clock_in || !canClock) && <div className="cbcard">
        <StatePill s={st} />
        {c.clock_in && (
          <span className="cbtime" title={onShift ? `In at ${c.clock_in}, ${worked} so far` : `${c.clock_in} to ${c.clock_out}, ${worked} worked`}>
            <b>{c.clock_in}</b>{c.clock_out && <><span className="cbdash">–</span><b>{c.clock_out}</b></>}
            <small>{worked}</small>
          </span>
        )}
        {onShift && (
          <button className={`cbbrk${running ? ' live' : ''}${menu ? ' open' : ''}`} aria-expanded={menu} aria-haspopup="true" onClick={() => setMenu(m => !m)}>
            {running ? <><i className="cblive" />{breakDef(running).name} · {stretchMins(e?.breaks[running], ctx.now)}m</> : 'Breaks'}
            <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" /></svg>
          </button>
        )}
      </div>}
      {canClock && !c.clock_in && <ClockButton slot="bar" className="cbgo in" action={() => clock.clockIn(ctx)} confirm="Confirm clock in?" done="Clocked in"><Icon name="clock" />Clock in</ClockButton>}
      {canClock && onShift && (
        <ClockOutButton slot="bar" className="cbgo out" action={() => clock.clockOut(ctx)}
          summary={`In at ${c.clock_in}, ${worked} worked so far${c.taken ? `, ${c.taken}m of breaks` : ''}.`}><Icon name="clock" />Clock out</ClockOutButton>
      )}
      {c.clock_out && <Flash slot="bar" className="cbflash" />}
      {menu && onShift && (
        <div className="cbmenu" role="menu" aria-label="Breaks">
          <BreakButtons ctx={ctx} pid={pid} e={e} menu />
        </div>
      )}
    </div>
  )
}
