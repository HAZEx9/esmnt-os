// Quasar · designed and built by Haze
import { useState } from 'react'
import { Avatar } from '../../components/Avatar'
import { useMe } from '../../lib/auth'
import { useAway, useClock, useTimeCtx } from '../../data/time'
import { AWAY, BREAKS, BREAK_ALLOWANCE, JLL } from '../../domain/constants'
import { dayCalc, expectedDayMin, holidayOn, isRestDay, lateBy, shiftOf, shiftSpanMin, shiftState, stretchMins, suspendedOn, weekWorked, awayNow } from '../../domain/time'
import { dowOf, dur, longDate, todayYmd } from '../../domain/dates'
import { PageSkeleton } from '../../components/Skeleton'
import { ConfirmButton } from '../../components/ConfirmButton'
import { BreakButtons, ClockButton, ClockOutButton, StatePill, activeEntry } from './TimeBits'
import '../../styles/ops.css'

type Filter = 'all' | 'on' | 'brk' | 'notIn' | 'done' | 'leave'

/* Operations › Today. Your own shift first - where you are, what you have used, the one
   button that matters now - then, for whoever runs the floor, everyone else: counted in
   tiles that also filter, and listed with whoever needs a look first. Reps clock only
   themselves; nobody may do it for anyone else. Training and Meeting are set by a supervisor. */
export function Today() {
  const me = useMe()
  const { ctx, isLoading, error } = useTimeCtx()
  const clock = useClock()
  const setAway = useAway()
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  if (error) return <div className="page"><div className="card">Could not load the floor: {(error as Error).message}</div></div>
  if (isLoading || !ctx || !me.person) return <PageSkeleton />

  const pid = me.person.id
  const d = todayYmd(ctx.now)
  const sh = shiftOf(ctx, pid)
  /* The shift in one line, always shown; the break and lateness rules folded under it. */
  let rule = `Mon-Fri, ${sh.name} ${sh.start_time} to ${sh.end_time} - ${shiftSpanMin(sh) / 60}h on site.`
  let rules: string | null = BREAKS.map(b => `${b.name} ${b.mins}m`).join(', ') +
    ` = ${BREAK_ALLOWANCE} minutes unpaid, so a full day is ${dur(expectedDayMin(ctx, pid))} worked - inside the 8 hours Art. 56(A) allows. ` +
    'In the first two hours only the RR is open; nothing in the last two. Start and stop each break yourself; what you take is what comes off. ' +
    `Clocking in more than ${ctx.settings.grace_min} min late costs ${ctx.settings.late_penalty}h of annual leave.`
  const hol = holidayOn(ctx, d)
  if (isRestDay(d)) { rule = 'Weekly holiday (Art. 60(A)). Any hours worked today are paid at 150% (Art. 59(B)).'; rules = null }
  else if (hol) { rule = `${hol} - a public holiday. Hours worked today are paid at 150% (Art. 59(B)).`; rules = null }
  else if (dowOf(d) === 6) { rule = 'Saturday - working time only for people the supervisor has assigned.'; rules = null }



  /* everyone's day, worked out once */
  /* full access sees the floor; a team lead sees their team and themselves; everyone else themselves */
  const lead = !me.can.full && me.can.supervise
  const people = (me.can.full ? ctx.people : lead ? ctx.people.filter(p => p.id === pid || p.manager_id === pid) : ctx.people.filter(p => p.id === pid)).map(p => {
    const { d: ad, e } = activeEntry(ctx, p.id)
    const c = dayCalc(ctx, p.id, ad)
    const st = shiftState(ctx, p.id, ad, c, e)
    return { p, ad, e, c, st, onShift: !!c.clock_in && !c.clock_out, onBreak: st.cls === 'brk', late: lateBy(ctx, p.id, ad), wk: weekWorked(ctx, p.id, ad) }
  })
  const n = (f: Filter) => people.filter(x => matches(x, f)).length
  function matches(x: typeof people[number], f: Filter) {
    return f === 'all' || (f === 'brk' ? x.onBreak : f === 'on' ? x.st.tally === 'on' : x.st.tally === f)
  }

  /* ---- your shift ---- */
  const mine = people.find(x => x.p.id === pid)!
  const canClock = !mine.c.leave && !suspendedOn(ctx, pid, mine.ad)
  const full = expectedDayMin(ctx, pid)
  const done = Math.min(100, Math.round(((mine.c.worked ?? 0) / Math.max(1, full)) * 100))
  const why = mine.c.leave ? 'You are on leave today.' : !canClock ? 'You are suspended today.' : ''

  /* ---- the floor: who needs a look first ---- */
  const order = (x: typeof people[number]) => (x.onBreak ? 0 : x.st.cls === 'away' ? 1 : x.st.tally === 'on' ? 2 : x.st.tally === 'notIn' ? 3 : x.st.tally === 'done' ? 4 : x.st.tally === 'leave' ? 5 : 6)
  const needle = q.trim().toLowerCase()
  const floor = people
    .filter(x => x.p.id !== pid && matches(x, filter) && (!needle || x.p.name.toLowerCase().includes(needle)))
    .sort((a, b) => order(a) - order(b) || a.p.name.localeCompare(b.p.name))
  const tiles: { id: Filter; name: string; tone: string }[] = [
    { id: 'on', name: 'On shift', tone: 'ok' }, { id: 'brk', name: 'On break', tone: 'miss' },
    { id: 'notIn', name: 'Not in', tone: 'mute' }, { id: 'done', name: 'Done', tone: 'mute' },
    ...(n('leave') ? [{ id: 'leave' as Filter, name: 'On leave', tone: 'accent' }] : []),
  ]

  return (
    <div className="page wide today">
      <header className="page-head">
        <div>
          <h1>Today</h1>
          <p>{longDate(d)} · {rule}</p>
          {rules && <details className="trules"><summary>Break rules</summary><p>{rules}</p></details>}
        </div>
      </header>

      {/* ---- your shift ---- */}
      <section className="myshift" aria-label="Your shift">
        <div className="mshead">
          <div>
            <span className="eyebrow">Your shift</span>
            <div className="msstate"><StatePill s={mine.st} />{mine.late > 0 && <span className="lateflag">{dur(mine.late)} late</span>}</div>
            <small className="muted">{sh.name} · {sh.start_time}–{sh.end_time}</small>
          </div>
          <div className="msact">
            {why && <small className="muted">{why}</small>}
            {canClock && !mine.c.clock_in && <ClockButton slot="today" className="btn big" action={() => clock.clockIn(ctx)} confirm="Confirm clock in?" done="Clocked in">Clock in</ClockButton>}
            {canClock && mine.onShift && (
              <ClockOutButton slot="today" className="btn big" action={() => clock.clockOut(ctx)}
                summary={`In at ${mine.c.clock_in}, ${dur(mine.c.worked)} worked so far${mine.c.taken ? `, ${mine.c.taken}m of breaks` : ''}.`}>Clock out</ClockOutButton>
            )}
            {canClock && mine.c.clock_in && mine.c.clock_out && <ClockButton slot="today" className="btn ghost" action={() => clock.clear(ctx)} confirm="Clear today's times?" done="Cleared">Clear</ClockButton>}
          </div>
        </div>
        <div className="msfigs">
          <Fig label="In" value={mine.c.clock_in || '–'} />
          <Fig label="Out" value={mine.c.clock_out || '–'} />
          <Fig label="Break" value={mine.c.taken === null ? '–' : `${mine.c.taken} / ${BREAK_ALLOWANCE}m`} bad={!!mine.c.overBreak} />
          <Fig label="Worked" value={dur(mine.c.worked)} />
          <Fig label="This week" value={dur(mine.wk)} bad={mine.wk > JLL.WEEK * 60} />
        </div>
        {mine.c.clock_in && (
          <div className="msbar" role="progressbar" aria-label="Worked of a full day" aria-valuenow={done} aria-valuemin={0} aria-valuemax={100}>
            <i style={{ width: `${done}%` }} /><small>{done}% of a {dur(full)} day</small>
          </div>
        )}
        {mine.onShift && <BreakButtons ctx={ctx} pid={pid} e={mine.e} />}
      </section>

      {/* open on a wide screen; on a phone folded to its point, a tap away from the full rule */}
      <details className="warnbar" open={!matchMedia('(max-width: 720px)').matches}>
        <summary><b>Your time is yours to keep.</b><span className="warnshort"> Clocking for anyone else is a <b>written warning</b>.</span></summary>
        {' '}Clocking in, clocking out or running a break on another agent&rsquo;s behalf is a <b>written warning</b> - three of those are grounds for dismissal without notice under Art. 28(D). Training and Meeting are set by a supervisor on request and are paid; using them to sit out of the queue is the same offence.
      </details>

      {me.can.full || lead ? (
        <section aria-label="The floor">
          {/* ---- counts that filter ---- */}
          <div className="tiles" role="group" aria-label="Show">
            {tiles.map(t => (
              <button key={t.id} className={`tile t-${t.tone}${filter === t.id ? ' on' : ''}`} aria-pressed={filter === t.id}
                onClick={() => setFilter(f => (f === t.id ? 'all' : t.id))}>
                <span>{t.name}</span><b className="numpop" key={`${t.id}${n(t.id)}`}>{n(t.id)}</b>
              </button>
            ))}
          </div>

          <div className="floorhead">
            <h2>The floor <small>{filter === 'all' ? `${floor.length} people` : `${floor.length} ${tiles.find(t => t.id === filter)?.name.toLowerCase()}`}</small></h2>
            {filter !== 'all' && <button className="satbtn" onClick={() => setFilter('all')}>Show everyone</button>}
            <input className="input fsearch" type="search" placeholder="Find someone" aria-label="Find someone on the floor" value={q} onChange={e => setQ(e.target.value)} />
          </div>

          <div className="ftable" role="table" aria-label="Everyone on today">
            <div className="frow fhead" role="row">
              <span role="columnheader">Person</span><span role="columnheader">Status</span>
              <span role="columnheader" className="r">In</span><span role="columnheader" className="r">Out</span>
              <span role="columnheader" className="r">Break</span><span role="columnheader" className="r">Worked</span>
              <span role="columnheader" className="r">Week</span><span role="columnheader" className="r"><span className="sr">Set</span></span>
            </div>
            <div className="tlist">
              {floor.map(x => {
                const awK = awayNow(x.e)
                return (
                  <div className="frow" role="row" key={x.p.id}>
                    <span className="fwho" role="cell">
                      <Avatar id={x.p.id} name={x.p.name} size={32} />
                      <span><b>{x.p.name}</b><small>{shiftOf(ctx, x.p.id).name}{x.p.title ? ` · ${x.p.title}` : ''}</small></span>
                    </span>
                    <span className="fstate" role="cell"><StatePill s={x.st} />{x.late > 0 && <span className="lateflag">{dur(x.late)} late</span>}</span>
                    <Cell label="In" v={x.c.clock_in || '–'} />
                    <Cell label="Out" v={x.c.clock_out || '–'} />
                    <Cell label="Break" v={x.c.taken === null ? '–' : `${x.c.taken}m`} bad={!!x.c.overBreak} />
                    <Cell label="Worked" v={dur(x.c.worked)} />
                    <Cell label="Week" v={dur(x.wk)} bad={x.wk > JLL.WEEK * 60} />
                    <span className="fact" role="cell">
                      {x.onShift && AWAY.map(a => {
                        const on = awK === a.id
                        const used = stretchMins(x.e?.away[a.id], ctx.now)
                        return (
                          <ConfirmButton key={a.id} className={`awbtn${on ? ' on' : ''}`} disabled={!!awK && !on}
                            title={`${on ? 'End' : 'Start'} ${a.name} for ${x.p.name}`} run={() => setAway(ctx, x.p.id, a.id)}
                            confirm={`${on ? 'End' : 'Start'} ${a.name.toLowerCase()}?`} done={on ? `${a.name} ended` : `${a.name} started`}>
                            {on ? `End ${a.name} · ${used}m` : `${a.name}${used ? ` · ${used}m` : ''}`}
                          </ConfirmButton>
                        )
                      })}
                    </span>
                  </div>
                )
              })}
              {!floor.length && <div className="fempty">{needle ? `Nobody called “${q}”.` : 'Nobody here right now.'}</div>}
            </div>
          </div>
        </section>
      ) : <p className="tnote">You are clocking yourself in and out. Supervisors see the whole team.</p>}
    </div>
  )
}

function Fig({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  return <div className="fig"><span>{label}</span><b className={bad ? 'bad' : undefined}>{value}</b></div>
}
function Cell({ label, v, bad }: { label: string; v: string; bad?: boolean }) {
  return <span className="fnum" role="cell" data-label={label}><b className={bad ? 'bad' : undefined}>{v}</b></span>
}
