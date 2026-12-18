// Quasar · designed and built by Haze
import { type ReactNode } from 'react'
import { ConfirmButton } from '../../components/ConfirmButton'
export { Flash } from '../../components/ConfirmButton'
import { BREAKS, FLOOR_OUT_MAX, breakDef, awayDef, type BreakId } from '../../domain/constants'
import { activeDate, breakWindow, onBreakNow, runningBreak, stretchMins, awayNow, type ClockDay, type ShiftState, type TimeCtx } from '../../domain/time'
import { useClock } from '../../data/time'

export function StatePill({ s }: { s: ShiftState }) {
  /* keyed by state, so a change (Not in → On shift) re-mounts the pill and it animates in */
  return <span key={s.state} className={`tstate ${s.cls}`} style={s.color ? { ['--bc' as string]: s.color } : undefined}>{s.state}</span>
}

/* Your four break buttons. Used by your row on Today and by the clock in the top bar, so
   the two can never disagree about what is open. Compact keeps a blocked button pressable
   so the tap explains itself — a tooltip is no use on a phone. */
export function BreakButtons({ ctx, pid, e, compact = false, menu = false }: { ctx: TimeCtx; pid: string; e: ClockDay | null; compact?: boolean; menu?: boolean }) {
  const clock = useClock()
  const running = runningBreak(e)
  const outNow = onBreakNow(ctx).filter(x => x.pid !== pid)
  const floorWhy = outNow.length >= FLOOR_OUT_MAX
    ? `${FLOOR_OUT_MAX} already off the floor - ${outNow.map(x => ctx.people.find(p => p.id === x.pid)?.name ?? x.pid).join(' and ')}` : ''
  const awayK = awayNow(e)
  const whyFor = (id: BreakId) => {
    if (awayK) return `You are in ${awayDef(awayK).name}. Your supervisor ends that first.`
    const w = breakWindow(ctx, pid, id)
    return !w.ok ? w.why! : floorWhy
  }
  const blockWhy = whyFor('b1')

  /* every break press confirms on the button itself, then says what it did there */
  const press = (id: BreakId) => () => clock.toggleBreak(ctx, id)
  const ask = (live: boolean, name: string) => (live ? `End ${name.toLowerCase()}?` : `Start ${name.toLowerCase()}?`)
  const did = (live: boolean, name: string) => (live ? `${name} ended` : `${name} started`)

  /* the top bar's menu: one row per break - its colour, name, time used, a bar, and what a click does */
  if (menu) {
    const why = !running ? blockWhy : ''
    return (
      <div className="brkmenu">
        {why && <p className="brknote">{why}</p>}
        {BREAKS.map(bd => {
          const rec = e?.breaks[bd.id]
          const mins = stretchMins(rec, ctx.now)
          const live = !!rec?.since
          const over = mins > bd.mins
          const waiting = !!bd.after && stretchMins(e?.breaks[bd.after], ctx.now) < breakDef(bd.after).mins
          const blocked = !!whyFor(bd.id) && !live
          const off = (!!running && running !== bd.id) || (waiting && !live) || blocked
          const state = live ? `${mins}m of ${bd.mins}m` : over ? `${mins - bd.mins}m over` : mins >= bd.mins ? 'Taken' : mins > 0 ? `${bd.mins - mins}m left`
            : waiting ? `After ${breakDef(bd.after!).name}` : `${bd.mins}m`
          const act = live ? 'Stop' : off ? '' : mins > 0 ? 'Resume' : 'Start'
          return (
            <ConfirmButton key={bd.id} className={`brkrow${live ? ' live' : ''}${over ? ' over' : ''}${off ? ' off' : ''}`} style={{ ['--bc' as string]: bd.c }}
              disabled={off} title={off && !waiting ? whyFor(bd.id) || undefined : undefined}
              run={press(bd.id)} confirm={ask(live, bd.name)} done={did(live, bd.name)}>
              {(cs, msg) => <>
                <i className="brkdot" />
                <span className="brkname"><b>{bd.name}</b><small>{cs === 'idle' ? state : msg || 'Working…'}</small></span>
                {cs === 'idle' ? act && <span className="brkact">{act}</span>
                  : cs === 'armed' ? <span className="brkact">Confirm</span>
                  : cs === 'done' ? <span className="brkact">✓</span> : null}
                <span className="brkbar"><span style={{ width: `${Math.min(100, (mins / bd.mins) * 100)}%` }} /></span>
              </>}
            </ConfirmButton>
          )
        })}
      </div>
    )
  }

  return (
    <div className="brks">
      {BREAKS.map(bd => {
        const rec = e?.breaks[bd.id]
        const mins = stretchMins(rec, ctx.now)
        const live = !!rec?.since
        const left = bd.mins - mins, over = mins > bd.mins
        const waiting = !!bd.after && stretchMins(e?.breaks[bd.after], ctx.now) < breakDef(bd.after).mins
        const cls = live ? 'live' : over ? 'over' : mins > 0 ? 'part' : ''
        const lbl = live ? `Stop · ${mins}m`
          : over ? `${bd.name} · ${compact ? `+${mins - bd.mins}m` : `${mins}m, ${mins - bd.mins} over`}`
          : mins > 0 ? `${bd.name} · ${left}m left`
          : waiting ? (compact ? bd.name : `${bd.name} · after ${breakDef(bd.after!).name}`)
          : compact ? bd.name : `${bd.name} · ${bd.mins}m`
        const blocked = !!whyFor(bd.id) && !live
        const tip = blocked ? whyFor(bd.id) : waiting && !live && compact ? `After ${breakDef(bd.after!).name}` : ''
        const off = (!!running && running !== bd.id) || (waiting && !live) || blocked
        return (
          <ConfirmButton key={bd.id} className={`brkbtn ${cls}${off && compact ? ' blocked' : ''}`} style={{ ['--bc' as string]: bd.c }}
            disabled={off && !compact} ariaDisabled={off && compact} title={tip || undefined}
            run={press(bd.id)} confirm={off ? false : ask(live, bd.name)} done={did(live, bd.name)}>{lbl}</ConfirmButton>
        )
      })}
      {blockWhy && !running && !compact && <span className="brkwhy">{blockWhy}</span>}
    </div>
  )
}

export const activeEntry = (ctx: TimeCtx, pid: string) => {
  const d = activeDate(ctx, pid)
  return { d, e: ctx.days.get(`${pid}|${d}`) ?? null }
}

/* Clocking in, out or clearing the day confirms on the button itself (no pop-up): the first
   press turns it into the question, the second does it, and the button then says it is done.
   Used by the top bar, Today and the phone. The day so far shows on the armed button's tip. */
export function ClockButton({ className, children, summary, disabled, action, confirm, done, slot }: {
  className: string; children: ReactNode; summary?: string; disabled?: boolean
  action: () => Promise<unknown>; confirm: string; done: string; slot: string
}) {
  return <ConfirmButton className={className} disabled={disabled} title={summary} run={action} confirm={confirm} done={done} slot={slot}>{children}</ConfirmButton>
}
export function ClockOutButton(p: { className: string; children: ReactNode; summary: string; disabled?: boolean; action: () => Promise<unknown>; slot: string }) {
  return <ClockButton {...p} confirm="Confirm clock out?" done="Clocked out" />
}
