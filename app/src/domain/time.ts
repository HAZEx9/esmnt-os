// Quasar · designed and built by Haze
/* Time and attendance: shifts, punches, breaks, lateness and the working day.
   Ported rule for rule from the first version; see the comments for why each one is so. */
import { AWAY, BREAKS, BREAK_ALLOWANCE, BREAK_EDGE, FLOOR_OUT_MAX, JLL, awayDef, breakDef, leaveType, prizeByName, type AwayId, type BreakId } from './constants'
import { addDays, dowOf, eachDate, fromYmd, since, toMin, ymd, minsNow } from './dates'
import type { Person } from './people'

export interface Shift { id: string; name: string; start_time: string; end_time: string; sort: number }
export interface Settings { grace_min: number; late_penalty: number; fx_jod_per_usd: number; hidden_groups: string[] }
export interface Stretch { used: number; since: string | null }
export interface ClockDay {
  person_id: string
  day: string
  clock_in: string | null
  clock_out: string | null
  manual_break: number
  breaks: Partial<Record<BreakId, Stretch>>
  away: Partial<Record<AwayId, Stretch>>
}
export interface Leave { id: string; person_id: string; type: string; from_date: string; to_date: string; days: number; note: string; status: 'pending' | 'approved' | 'rejected'; created_by: string | null; decided_by: string | null; created_at: string; decided_at: string | null }
export interface Holiday { from: string; to: string; name: string }
export interface Suspension { id: string; person_id: string; from_date: string; to_date: string; reason: string }
export interface Spin { id: string; person_id: string; prize: string; created_at: string }

/* Everything the rules need to answer a question about time. */
export interface TimeCtx {
  people: Person[]
  shifts: Shift[]
  settings: Settings
  days: Map<string, ClockDay>        // key: person|day
  leave: Leave[]
  holidays: Holiday[]
  suspensions: Suspension[]
  saturdays: Set<string>             // key: person|day
  spins: Spin[]
  now: Date
}
export const dayKey = (pid: string, day: string) => `${pid}|${day}`
export const entry = (ctx: TimeCtx, pid: string, day: string) => ctx.days.get(dayKey(pid, day)) ?? null

/* ---- shifts ---- */
export function shiftOf(ctx: TimeCtx, pid: string): Shift {
  const p = ctx.people.find(x => x.id === pid)
  return ctx.shifts.find(s => s.id === p?.shift_id) ?? ctx.shifts[0] ?? { id: 'a', name: 'Shift A', start_time: '16:00', end_time: '01:00', sort: 1 }
}
export function shiftSpanMin(sh: Shift) {
  const d = toMin(sh.end_time)! - toMin(sh.start_time)!
  return d <= 0 ? d + 24 * 60 : d
}
/** a full working day: nine hours on site less the unpaid breaks, capped at Art. 56(A)'s 8 */
export function expectedDayMin(ctx: TimeCtx, pid: string) {
  return Math.min(JLL.DAY * 60, Math.max(0, shiftSpanMin(shiftOf(ctx, pid)) - BREAK_ALLOWANCE))
}

/* Night shifts cross midnight, so a shift is filed under the date it STARTED: clocking out
   at 05:00 closes last night's row rather than opening an empty one this morning. */
export function shiftDateNow(ctx: TimeCtx, pid: string) {
  const startM = toMin(shiftOf(ctx, pid).start_time)!
  if (startM >= 12 * 60 && minsNow(ctx.now) < 12 * 60) {
    const d = new Date(ctx.now); d.setDate(d.getDate() - 1); return ymd(d)
  }
  return ymd(ctx.now)
}
/** the row a punch should land on: an already-open shift wins, else today's shift date */
export function punchDate(ctx: TimeCtx, pid: string) {
  const t = shiftDateNow(ctx, pid), e = entry(ctx, pid, t)
  if (e?.clock_in && !e.clock_out) return t
  const y = addDays(t, -1), ey = entry(ctx, pid, y)
  if (ey?.clock_in && !ey.clock_out) return y
  return t
}
/** which row Today shows for someone */
export function activeDate(ctx: TimeCtx, pid: string) {
  const t = shiftDateNow(ctx, pid), e = entry(ctx, pid, t)
  if (e && (e.clock_in || e.clock_out)) return t
  const y = addDays(t, -1), ey = entry(ctx, pid, y)
  if (ey?.clock_in && !ey.clock_out) return y
  return t
}

/* ---- the calendar ---- */
export const isRestDay = (d: string) => dowOf(d) === JLL.REST_DAY
export function holidayOn(ctx: TimeCtx, d: string) {
  return ctx.holidays.find(h => d >= h.from && d <= h.to)?.name ?? ''
}
/** Mon–Fri are scheduled; Saturday only when a supervisor assigned it; Sunday is the weekly holiday */
export function scheduled(ctx: TimeCtx, pid: string, d: string) {
  const w = dowOf(d)
  if (w >= 1 && w <= 5) return true
  if (w === 6) return ctx.saturdays.has(dayKey(pid, d))
  return false
}
/** only approved leave takes a day off the calendar */
export function leaveOn(ctx: TimeCtx, pid: string, d: string) {
  return ctx.leave.find(L => L.person_id === pid && L.status === 'approved' && d >= L.from_date && d <= L.to_date) ?? null
}
export function suspendedOn(ctx: TimeCtx, pid: string, d: string) {
  return ctx.suspensions.find(s => s.person_id === pid && d >= s.from_date && d <= s.to_date) ?? null
}
/** Art. 61(A): weekly and public holidays inside a leave are not counted against it */
export function countableLeaveDays(ctx: TimeCtx, from: string, to: string) {
  let n = 0
  eachDate(from, to, d => { if (!isRestDay(d) && !holidayOn(ctx, d)) n++ })
  return n
}

/* ---- breaks and away time ----
   A break is a running total, not a single stretch: stopping banks what was used, so a rep
   can step away twice on the same break and only the time actually taken comes off. */
export function stretchMins(rec: Stretch | undefined | null, now: Date) {
  if (!rec) return 0
  return (rec.used || 0) + (rec.since ? since(rec.since, now) : 0)
}
export function runningBreak(e: ClockDay | null): BreakId | null {
  if (!e) return null
  return BREAKS.find(b => e.breaks[b.id]?.since)?.id ?? null
}
/** null means "no break record" (the manual figure applies), not "took none" */
export function breaksTaken(e: ClockDay | null, now: Date): number | null {
  if (!e || !Object.keys(e.breaks).length) return null
  return BREAKS.reduce((a, b) => a + stretchMins(e.breaks[b.id], now), 0)
}
export function awayNow(e: ClockDay | null): AwayId | null {
  if (!e) return null
  return AWAY.find(a => e.away[a.id]?.since)?.id ?? null
}

/** Nobody goes on break in the first two hours of a shift or the last two — the floor has
    to be covered when it opens and when it closes. The RR is the exception early on. */
export function breakWindow(ctx: TimeCtx, pid: string, which?: BreakId): { ok: boolean; why?: string } {
  const sh = shiftOf(ctx, pid), span = shiftSpanMin(sh)
  let s = minsNow(ctx.now) - toMin(sh.start_time)!
  if (s < 0) s += 24 * 60
  if (s >= span) return { ok: false, why: `You are outside your shift hours (${sh.start_time} to ${sh.end_time}).` }
  if (s < BREAK_EDGE) {
    if (which && breakDef(which).earlyOk) return { ok: true }
    return { ok: false, why: `Only the RR in the first two hours. ${BREAK_EDGE - s} minutes until the rest open up.` }
  }
  if (s > span - BREAK_EDGE) return { ok: false, why: 'No breaks in the last two hours of the shift.' }
  return { ok: true }
}
export function onBreakNow(ctx: TimeCtx) {
  const out: { pid: string; which: BreakId; mins: number; day: string }[] = []
  for (const p of ctx.people) {
    const d = activeDate(ctx, p.id), e = entry(ctx, p.id, d), w = runningBreak(e)
    if (w && e) out.push({ pid: p.id, which: w, mins: stretchMins(e.breaks[w], ctx.now), day: d })
  }
  return out
}
export function onAwayNow(ctx: TimeCtx) {
  const out: { pid: string; kind: AwayId; mins: number }[] = []
  for (const p of ctx.people) {
    const e = entry(ctx, p.id, activeDate(ctx, p.id)), k = awayNow(e)
    if (k && e) out.push({ pid: p.id, kind: k, mins: stretchMins(e.away[k], ctx.now) })
  }
  return out
}

/** Why `pid` cannot start (or resume) `which` right now, or '' if they can. Stopping a
    running break is always allowed. */
export function whyNoBreak(ctx: TimeCtx, pid: string, which: BreakId): string {
  const e = entry(ctx, pid, activeDate(ctx, pid))
  if (!e?.clock_in || e.clock_out) return 'You are not on shift.'
  const run = runningBreak(e)
  if (run === which) return ''
  if (run) return 'One break at a time.'
  const aw = awayNow(e)
  if (aw) return `You are in ${awayDef(aw).name}. Your supervisor ends that first.`
  const bd = breakDef(which)
  if (bd.after) {
    const prev = breakDef(bd.after), pm = stretchMins(e.breaks[bd.after], ctx.now)
    if (pm < prev.mins) return `${prev.name} comes first. ${prev.mins - pm} of its ${prev.mins} minutes are still going spare.`
  }
  const w = breakWindow(ctx, pid, which)
  if (!w.ok) return w.why!
  const out = onBreakNow(ctx).filter(x => x.pid !== pid)
  if (out.length >= FLOOR_OUT_MAX) {
    const names = out.map(x => ctx.people.find(p => p.id === x.pid)?.name ?? x.pid)
    return `Only ${FLOOR_OUT_MAX} off the floor at a time. ${names.join(' and ')} ${out.length === 1 ? 'is' : 'are'} out.`
  }
  return ''
}

/* ---- break minutes won on the wheel ----
   Spent automatically on the shifts that follow the win, at most one prize's worth a day,
   until the pool runs out. Deterministic, so the timesheet always shows the same thing. */
export function breakCreditMap(ctx: TimeCtx, pid: string): Record<string, number> {
  const wins = ctx.spins
    .filter(s => s.person_id === pid && prizeByName(s.prize)?.breakMin)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  const days = [...ctx.days.values()].filter(e => e.person_id === pid).sort((a, b) => a.day.localeCompare(b.day))
  const map: Record<string, number> = {}
  for (const w of wins) {
    const mins = prizeByName(w.prize)!.breakMin!
    const won = ymd(new Date(w.created_at))
    for (const e of days) {
      if (e.day < won || !e.clock_in || !e.clock_out || map[e.day]) continue
      if (e.manual_break <= 0) continue
      map[e.day] = Math.min(mins, e.manual_break)
      break
    }
  }
  return map
}

/* ---- the working day ----
   Worked time is the span less the unpaid break actually taken, which is what makes a
   nine-hour shift an eight-hour working day under Art. 56(A). */
export interface DayCalc {
  day: string; rest: boolean; holiday: string; scheduled: boolean; leave: Leave | null
  clock_in: string; clock_out: string; brk: number; taken: number | null; overBreak: number; brkCredit: number
  span: number | null; worked: number | null; regular: number; ot: number; rate: number
  flags: { t: string; cite: string; hard: boolean }[]
}
export function dayCalc(ctx: TimeCtx, pid: string, d: string, credits?: Record<string, number>): DayCalc {
  const e = entry(ctx, pid, d)
  const rest = isRestDay(d), hol = holidayOn(ctx, d)
  const taken = breaksTaken(e, ctx.now)
  const r: DayCalc = {
    day: d, rest, holiday: hol, scheduled: scheduled(ctx, pid, d), leave: leaveOn(ctx, pid, d),
    clock_in: e?.clock_in ?? '', clock_out: e?.clock_out ?? '',
    brk: taken !== null ? taken : e ? e.manual_break : JLL.BREAK,
    taken, overBreak: taken === null ? 0 : Math.max(0, taken - BREAK_ALLOWANCE), brkCredit: 0,
    span: null, worked: null, regular: 0, ot: 0, rate: 1, flags: [],
  }
  const i = toMin(r.clock_in), o = toMin(r.clock_out)
  if (i == null || o == null) return r
  let span = o - i
  if (span < 0) span += 24 * 60
  r.span = span
  r.brkCredit = (credits ?? breakCreditMap(ctx, pid))[d] ?? 0   // won break minutes are paid
  r.worked = Math.max(0, span - Math.max(0, r.brk - r.brkCredit))
  if (rest || hol) { r.regular = 0; r.ot = r.worked; r.rate = JLL.OT_REST }          // Art. 59(B)
  else { r.regular = Math.min(r.worked, JLL.DAY * 60); r.ot = Math.max(0, r.worked - JLL.DAY * 60); r.rate = r.ot ? JLL.OT : 1 }
  if (span > JLL.SPAN * 60) r.flags.push({ t: 'Span over 11h', cite: 'Art. 56(B)', hard: true })
  if (!rest && !hol && r.worked > JLL.DAY * 60) r.flags.push({ t: 'Overtime - needs consent', cite: 'Art. 59(A)', hard: false })
  if (!r.scheduled && !rest && r.worked > 0) r.flags.push({ t: 'Unscheduled Saturday', cite: 'supervisor', hard: false })
  return r
}
/** weeks run Sunday to Saturday */
export function weekStart(d: string) { const x = fromYmd(d); x.setDate(x.getDate() - x.getDay()); return ymd(x) }
export function weekWorked(ctx: TimeCtx, pid: string, d: string) {
  const credits = breakCreditMap(ctx, pid)
  let total = 0, s = weekStart(d)
  for (let k = 0; k < 7; k++, s = addDays(s, 1)) total += dayCalc(ctx, pid, s, credits).worked ?? 0
  return total
}

/* ---- lateness ----
   A house rule, not a statutory one: arriving past the grace period costs a fixed number of
   hours of annual leave. An overnight shift starting at 20:00 can be clocked at 19:50, so a
   punch more than twelve hours "late" counts as early for the same shift. */
export function lateBy(ctx: TimeCtx, pid: string, d: string) {
  const e = entry(ctx, pid, d)
  if (!e?.clock_in) return 0
  if (!scheduled(ctx, pid, d) || holidayOn(ctx, d) || isRestDay(d)) return 0
  let over = toMin(e.clock_in)! - toMin(shiftOf(ctx, pid).start_time)!
  if (over < -12 * 60) over += 24 * 60
  if (over > 12 * 60) over -= 24 * 60
  return over > (ctx.settings.grace_min || 0) ? over : 0
}

/* ---- one state for a person's shift, shared by Today and the clock in the top bar ---- */
export interface ShiftState { state: string; cls: string; color?: string; tally: '' | 'on' | 'done' | 'leave' | 'notIn' }
export function shiftState(ctx: TimeCtx, pid: string, d: string, c: DayCalc, e: ClockDay | null): ShiftState {
  const today = ymd(ctx.now), susp = suspendedOn(ctx, pid, d)
  if (susp) return { state: `Suspended to ${susp.to_date}`, cls: 'susp', tally: '' }
  if (c.leave) return { state: `${leaveType(c.leave.type)?.name ?? 'On'} leave`, cls: 'leave', tally: 'leave' }
  if (c.clock_in && !c.clock_out) {
    const aw = awayNow(e), ob = runningBreak(e)
    if (aw && e) return { state: `In ${awayDef(aw).name} · ${stretchMins(e.away[aw], ctx.now)}m`, cls: 'away', tally: 'on' }
    if (ob && e) { const bd = breakDef(ob); return { state: `On ${bd.name} · ${stretchMins(e.breaks[ob], ctx.now)}m`, cls: 'brk', color: bd.c, tally: 'on' } }
    const label = d !== today ? `On shift since ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dowOf(d)]} ${Number(d.slice(8))}` : 'On shift'
    return { state: label, cls: 'in', tally: 'on' }
  }
  if (c.clock_in && c.clock_out) return { state: 'Clocked out', cls: 'out', tally: 'done' }
  if (isRestDay(today)) return { state: 'Weekly holiday', cls: 'rest', tally: '' }
  if (holidayOn(ctx, today)) return { state: 'Public holiday', cls: 'rest', tally: '' }
  if (!c.scheduled) return { state: 'Not scheduled', cls: 'off', tally: '' }
  return { state: 'Not in', cls: 'off', tally: 'notIn' }
}

/** worked so far on an open shift: from the punch, less breaks taken */
export function workedSoFar(ctx: TimeCtx, c: DayCalc) {
  if (!c.clock_in || c.clock_out) return c.worked
  return Math.max(0, since(c.clock_in, ctx.now) - (c.taken ?? 0))
}

/* ---- service and leave balances ---- */
export function serviceYears(p: Person | undefined, onDate?: string, now = new Date()) {
  if (!p?.start_date) return null
  const s = fromYmd(p.start_date), d = onDate ? fromYmd(onDate) : now
  let y = d.getFullYear() - s.getFullYear()
  if (d < new Date(d.getFullYear(), s.getMonth(), s.getDate())) y--
  return Math.max(0, y)
}
/** Art. 61(A): 14 days, 21 after five successive years. Art. 61(B): pro rata in the first year. */
export function annualEntitlement(p: Person | undefined, year: number) {
  const yrs = serviceYears(p, `${year}-12-31`)
  if (yrs == null) return { days: JLL.ANNUAL, note: 'no start date on file', prorated: false }
  if (yrs >= 5) return { days: JLL.ANNUAL_5Y, note: `${yrs} years of service`, prorated: false }
  const s = fromYmd(p!.start_date!)
  if (s.getFullYear() === year) {
    const served = (new Date(year, 11, 31).getTime() - s.getTime()) / 86_400_000 + 1
    return { days: Math.round(JLL.ANNUAL * Math.max(0, Math.min(1, served / 365)) * 10) / 10, note: 'pro rata, Art. 61(B)', prorated: true }
  }
  return { days: JLL.ANNUAL, note: `${yrs} years of service`, prorated: false }
}
export function leaveUsed(ctx: TimeCtx, pid: string, type: string, year: number, status: Leave['status'] = 'approved') {
  return ctx.leave.filter(L => L.person_id === pid && L.type === type && L.from_date.slice(0, 4) === String(year) && L.status === status)
    .reduce((a, L) => a + Number(L.days), 0)
}
export function lateDays(ctx: TimeCtx, pid: string, year: number) {
  return [...ctx.days.values()]
    .filter(e => e.person_id === pid && e.day.slice(0, 4) === String(year))
    .map(e => ({ day: e.day, by: lateBy(ctx, pid, e.day) }))
    .filter(x => x.by > 0)
    .sort((a, b) => a.day.localeCompare(b.day))
}
/** a house rule: each late arrival costs `late_penalty` hours of annual leave, at 8h a day */
export function latePenaltyDays(ctx: TimeCtx, pid: string, year: number) {
  const hours = lateDays(ctx, pid, year).length * (Number(ctx.settings.late_penalty) || 0)
  return { hours, days: hours / JLL.DAY }
}
/** requests a supervisor may decide: their team first, any supervisor for anyone but themselves */
export function pendingFor(ctx: TimeCtx, sup: string, isSup: boolean) {
  const team = ctx.people.filter(p => p.manager_id === sup).map(p => p.id)
  return ctx.leave.filter(L => L.status === 'pending' && (team.includes(L.person_id) || (isSup && L.person_id !== sup)))
    .sort((a, b) => a.from_date.localeCompare(b.from_date))
}
