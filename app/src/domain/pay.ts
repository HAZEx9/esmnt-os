// Quasar · designed and built by Haze
/* Pay: what someone is owed for a month, and the company books built on it.
   Basic pay, deductions and overtime are in dinars; commission in dollars. Figures are
   gross — tax and social security are not applied anywhere. */
import { JLL, OT_DIVISOR, leaveType, prizeByName } from './constants'
import { daysInMonth, pad2, periodOf, ymd } from './dates'
import { commDockPct, type Warning } from './sales'
import { breakCreditMap, dayCalc, expectedDayMin, suspendedOn, type Spin, type TimeCtx } from './time'

export interface Filing { id: string; person_id: string; period: string; deals: number; rate_usd: number; amount_usd: number; label: string; status: 'pending' | 'approved' | 'rejected'; filed_by: string | null; decided_by: string | null; created_at: string; decided_at: string | null }
export interface PayData { base: Record<string, number>; filings: Filing[]; warnings: Warning[]; fx: number }

const monthDays = (period: string) => {
  const [y, m] = period.split('-').map(Number)
  return Array.from({ length: daysInMonth(y, m - 1) }, (_, i) => `${period}-${pad2(i + 1)}`)
}

/* Scheduled hours not worked come off basic pay, measured per day against a full day (the
   shift less its breaks, so 7h 45m, not a flat 8). Overtime is paid at its own rate and never
   offsets a shortfall. Approved paid leave is covered; unpaid leave is not. A suspended day is
   simply off the roster — conduct reaches commission and nothing else. */
export function shortfallForMonth(ctx: TimeCtx, pid: string, period: string) {
  const full = expectedDayMin(ctx, pid), credits = breakCreditMap(ctx, pid)
  let scheduled = 0, covered = 0, short = 0, absent = 0, suspended = 0
  for (const d of monthDays(period)) {
    const c = dayCalc(ctx, pid, d, credits)
    if (!c.scheduled || c.holiday) continue
    if (suspendedOn(ctx, pid, d)) { suspended++; continue }
    scheduled += full
    if (c.leave && leaveType(c.leave.type)?.paid === 'full') { covered += full; continue }
    const gap = Math.max(0, full - c.regular)
    if (gap) { short += gap; if (!c.regular) absent++ }
  }
  return { scheduled, covered, short, absent, suspended, worked: scheduled - covered - short }
}
export function deduction(ctx: TimeCtx, pid: string, period: string, base: number) {
  const sf = shortfallForMonth(ctx, pid, period), hourly = base ? base / OT_DIVISOR : 0
  return { sf, hourly, value: (sf.short / 60) * hourly }
}
/* overtime in a month, split by the rate the law puts on it (Art. 59) */
export function otForMonth(ctx: TimeCtx, pid: string, period: string) {
  const credits = breakCreditMap(ctx, pid)
  let m125 = 0, m150 = 0
  for (const d of monthDays(period)) {
    const c = dayCalc(ctx, pid, d, credits)
    if (!c.worked) continue
    if (c.rest || c.holiday) m150 += c.ot; else m125 += c.ot
  }
  return { m125, m150 }
}
export function otValue(ctx: TimeCtx, pid: string, period: string, base: number) {
  const ot = otForMonth(ctx, pid, period)
  if (!base) return { ...ot, hourly: 0, v125: 0, v150: 0 }
  const hourly = base / OT_DIVISOR
  return { ...ot, hourly, v125: (ot.m125 / 60) * hourly * JLL.OT, v150: (ot.m150 / 60) * hourly * JLL.OT_REST }
}
/** cash won on the wheel in a month, paid with that month's wages */
export function wheelWins(spins: Spin[], pid: string, period: string) {
  return spins.filter(s => s.person_id === pid && periodOf(ymd(new Date(s.created_at))) === period && (prizeByName(s.prize)?.cash ?? 0) > 0)
}
export const commTotal = (filings: Filing[], pid: string, period: string, status: Filing['status']) =>
  filings.filter(f => f.person_id === pid && f.period === period && f.status === status).reduce((a, f) => a + Number(f.amount_usd), 0)

export function owed(ctx: TimeCtx, pay: PayData, pid: string, period: string) {
  const base = pay.base[pid] ?? 0
  const ot = otValue(ctx, pid, period, base)
  const commGross = commTotal(pay.filings, pid, period, 'approved')
  const dockPct = commDockPct(pay.warnings, pid, ctx.now), commDock = commGross * dockPct, comm = commGross - commDock
  const ded = deduction(ctx, pid, period, base)
  const basePaid = Math.max(0, base - ded.value)
  const prizeWins = wheelWins(ctx.spins, pid, period)
  const prize = prizeWins.reduce((a, s) => a + (prizeByName(s.prize)?.cash ?? 0), 0)
  const jod = basePaid + ot.v125 + ot.v150 + prize
  return {
    base, ded, basePaid, ot, prize, prizeWins, commGross, dockPct, commDock,
    comm,                                 // commission after conduct, in dollars
    jod, commJod: comm * pay.fx,
    total: jod + comm * pay.fx,           // combined, in dinars, at the stated rate
    pending: commTotal(pay.filings, pid, period, 'pending'),
  }
}

/* ---- the company books ---- */
export const OWNERS = [
  { name: 'Abe', pct: 60, c: '#2a78d6' },
  { name: 'Hamzeh', pct: 30, c: '#eb6834' },
  { name: 'Hasan', pct: 10, c: '#1baf7a' },
]
export const RETAIN_PCT = 20                 // a fifth of every profitable month stays in the business
export const FIN_CATS = {
  income: ['Client fees', 'Retainers', 'Commission share', 'Other income'],
  expense: ['Rent', 'Utilities', 'Software', 'Marketing', 'Equipment', 'Travel', 'Professional fees', 'Other cost'],
} as const
export interface FinLine { id: string; day: string; kind: 'income' | 'expense'; category: string; vendor: string; note: string; amount_jod: number; created_by: string | null; created_at: string }
export interface Withdrawal { id: string; day: string; amount_jod: number; note: string; created_by: string | null; created_at: string }

/** wages for a month: everything owed to everyone, straight from the pay engine */
export const payrollCost = (ctx: TimeCtx, pay: PayData, period: string) =>
  ctx.people.reduce((a, p) => a + owed(ctx, pay, p.id, period).total, 0)

export function pnl(lines: FinLine[], period: string, wages: number) {
  const rows = lines.filter(l => periodOf(l.day) === period)
  const income = rows.filter(l => l.kind === 'income').reduce((a, l) => a + Number(l.amount_jod), 0)
  const manual = rows.filter(l => l.kind === 'expense').reduce((a, l) => a + Number(l.amount_jod), 0)
  return { income, manual, wages, out: manual + wages, net: income - manual - wages, rows }
}
export const retainedFrom = (net: number) => (net > 0 ? (net * RETAIN_PCT) / 100 : 0)
export const distributableFrom = (net: number) => (net > 0 ? net - retainedFrom(net) : 0)
/** declared for a month: the whole share pot until someone says otherwise, never more */
export function declared(divs: Record<string, number>, period: string, net: number) {
  const cap = distributableFrom(net)
  return divs[period] == null ? cap : Math.min(cap, Math.max(0, Number(divs[period]) || 0))
}
export function breakdown(lines: FinLine[], period: string, kind: 'income' | 'expense', wages: number) {
  const out: Record<string, number> = {}
  for (const l of lines) if (periodOf(l.day) === period && l.kind === kind) out[l.category] = (out[l.category] ?? 0) + Number(l.amount_jod)
  if (kind === 'expense') out.Wages = (out.Wages ?? 0) + wages
  return out
}
export function lastMonths(n: number, now = new Date()) {
  return Array.from({ length: n }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}` })
}
