// Quasar · designed and built by Haze
/* Closes, commission bands, wheel spins and streaks. */
import { COMM_CAP, COMM_DOCK_EACH, DEAL_TIERS, SPIN_EVERY, SPIN_TYPES, WARN_WINDOW_M, type DealType } from './constants'
import { addDays, fromYmd, periodOf, ymd } from './dates'
import { canFilePay, isSupervisor, type Person } from './people'
import { holidayOn, leaveOn, scheduled, suspendedOn, type TimeCtx } from './time'

export interface Deal {
  id: string; person_id: string; day: string; nth: number; deal_ref: string; client: string; title: string
  type: DealType; fished_from: string | null; note: string; tags: string[]; gif: string; created_at: string
}
export interface Warning { id: string; person_id: string; day: string; kind: 'verbal' | 'written'; reason: string; issued_by: string | null; created_at: string
  /* the Ministry form's details (hrdocs); older rows have none */
  level?: string; category?: string; violation_day?: string | null; hearing_day?: string | null; clause?: string }

/* ---- the bands: reaching one lifts the rate on every deal that month ---- */
export type Tier = typeof DEAL_TIERS[number]
export function tierFor(deals: number): Tier | null {
  const n = Math.max(0, Math.floor(deals || 0))
  if (!n) return null
  return DEAL_TIERS.find(t => n >= t.from && n <= t.to) ?? DEAL_TIERS[DEAL_TIERS.length - 1]
}
export const dealRate = (n: number) => tierFor(n)?.rate ?? 0
export function commissionFor(deals: number) { const n = Math.max(0, Math.floor(deals || 0)); return n * dealRate(n) }
export function nextTier(deals: number) { const n = Math.max(0, Math.floor(deals || 0)); return DEAL_TIERS.find(t => t.from > n) ?? null }
export const tierLabel = (t: Tier) => (t.to === Infinity ? `${t.from}+` : `${t.from}-${t.to}`)

/* ---- counting ---- */
export const dealsOn = (deals: Deal[], pid: string, day: string) => deals.filter(d => d.person_id === pid && d.day === day).length
export const dealsInMonth = (deals: Deal[], pid: string, period: string) => deals.filter(d => d.person_id === pid && periodOf(d.day) === period).length
export const dealTitle = (d: Deal) => d.title || d.deal_ref || 'Closed'

/** the board is for people who sell — not supervisors, not whoever runs payroll */
export const reps = (people: Person[]) => people.filter(p => !isSupervisor(people, p.id) && !canFilePay(people, p.id))

/* ---- spins: every SPIN_EVERY OB or Fish closes, counted over the whole record ---- */
export const spinQualifying = (deals: Deal[], pid: string) => deals.filter(d => d.person_id === pid && SPIN_TYPES.includes(d.type)).length
export function spinBreakdown(deals: Deal[], pid: string) {
  const out: Record<string, number> = {}
  for (const d of deals) if (d.person_id === pid && SPIN_TYPES.includes(d.type)) out[d.type] = (out[d.type] ?? 0) + 1
  return out
}
export const spinsEarned = (deals: Deal[], pid: string) => Math.floor(spinQualifying(deals, pid) / SPIN_EVERY)
export const spinsLeft = (deals: Deal[], spins: { person_id: string }[], pid: string) =>
  Math.max(0, spinsEarned(deals, pid) - spins.filter(s => s.person_id === pid).length)
export function towardNextSpin(deals: Deal[], pid: string) { const q = spinQualifying(deals, pid) % SPIN_EVERY; return { got: q, need: SPIN_EVERY - q } }

/* ---- streaks: consecutive scheduled days with a close. Days nobody was rostered on —
   the weekly holiday, an unassigned Saturday, a holiday, approved leave — are skipped. ---- */
const countsFor = (ctx: TimeCtx, pid: string, d: string) =>
  scheduled(ctx, pid, d) && !holidayOn(ctx, d) && !leaveOn(ctx, pid, d) && !suspendedOn(ctx, pid, d)
export function streakOf(ctx: TimeCtx, deals: Deal[], pid: string) {
  const days = new Set(deals.filter(x => x.person_id === pid).map(x => x.day))
  const today = ymd(ctx.now)
  let d = today, run = 0, started = false
  for (let g = 0; g < 400; g++, d = addDays(d, -1)) {
    if (!countsFor(ctx, pid, d)) continue
    if (days.has(d)) { run++; started = true }
    else if (started || d !== today) break   // today may simply not have started yet
  }
  return run
}
export function bestStreak(ctx: TimeCtx, deals: Deal[], pid: string) {
  const days = [...new Set(deals.filter(x => x.person_id === pid).map(x => x.day))].sort()
  if (!days.length) return 0
  const set = new Set(days), end = ymd(ctx.now)
  let best = 0, run = 0
  for (let d = days[0], g = 0; d <= end && g < 3000; d = addDays(d, 1), g++) {
    if (!countsFor(ctx, pid, d)) continue
    if (set.has(d)) { run++; best = Math.max(best, run) } else run = 0
  }
  return best
}

/* ---- conduct reaches commission and nothing else ----
   Each live written warning docks 10%, capped at 25% however many are live. */
function monthsBetween(a: Date, b: Date) { return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) - (b.getDate() < a.getDate() ? 1 : 0) }
export const warningLive = (w: Warning, now: Date) => monthsBetween(fromYmd(w.day), now) < WARN_WINDOW_M
export const strikeCount = (ws: Warning[], pid: string, now: Date) => ws.filter(w => w.person_id === pid && w.kind === 'written' && warningLive(w, now)).length
export const commDockPct = (ws: Warning[], pid: string, now: Date) => Math.min(COMM_CAP, strikeCount(ws, pid, now) * COMM_DOCK_EACH)
