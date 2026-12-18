// Quasar · designed and built by Haze
/* The rules of the floor, in one place each. Change a number here and everything that
   quotes it — the calculations, the Docs page, the induction course — follows.
   Labour-law figures cite Jordanian Labour Law No. 8 of 1996 and its amendments. */

export const JLL = {
  DAY: 8,            // Art. 56(A) max working hours per day, breaks excluded
  WEEK: 48,          // Art. 56(A) max working hours per week
  SPAN: 11,          // Art. 56(B) work + rest may not exceed 11h in a day
  BREAK: 75,         // RR 15 + Break 1 15 + Break 2 15 + Lunch 30
  OT: 1.25,          // Art. 59(A) overtime, min 125% of normal wage, needs consent
  OT_REST: 1.5,      // Art. 59(B) weekly holiday / feast / public holiday
  REST_DAY: 0,       // Art. 60(A): a Mon–Fri week makes Sunday the weekly holiday
  ANNUAL: 14,        // Art. 61(A)
  ANNUAL_5Y: 21,     // Art. 61(A) after five successive years
  LEAVE_PART: 2,     // Art. 62 a split annual leave part may not be under two days
  SICK: 14,          // Art. 65 full pay
  SICK_EXT: 14,      // Art. 65 renewable
  MATERNITY_W: 10,   // Art. 70 weeks, at least six after delivery
  MATERNITY_POST: 6, // Art. 70
  NURSING: 1,        // Art. 71 paid nursing hour a day for a year
  PATERNITY: 3,      // Art. 66, as amended in 2019
  PILGRIMAGE: 14,    // Art. 66(A)(2) once in service, after five years
  EDUCATION: 14,     // Art. 66(A)(1)
  STUDY_M: 4,        // Art. 66(B) unpaid
  CHILDCARE_M: 12,   // Art. 67 unpaid
} as const

export type LeaveTypeId = 'annual' | 'sick' | 'maternity' | 'paternity' | 'pilgrimage' | 'education' | 'study' | 'childcare' | 'unpaid'
export const LEAVE_TYPES: { id: LeaveTypeId; name: string; paid: 'full' | 'unpaid'; cite: string }[] = [
  { id: 'annual', name: 'Annual', paid: 'full', cite: 'Art. 61' },
  { id: 'sick', name: 'Sick', paid: 'full', cite: 'Art. 65' },
  { id: 'maternity', name: 'Maternity', paid: 'full', cite: 'Art. 70' },
  { id: 'paternity', name: 'Paternity', paid: 'full', cite: 'Art. 66 (2019)' },
  { id: 'pilgrimage', name: 'Pilgrimage', paid: 'full', cite: 'Art. 66(A)(2)' },
  { id: 'education', name: 'Labour education', paid: 'full', cite: 'Art. 66(A)(1)' },
  { id: 'study', name: 'Study', paid: 'unpaid', cite: 'Art. 66(B)' },
  { id: 'childcare', name: 'Childcare', paid: 'unpaid', cite: 'Art. 67' },
  { id: 'unpaid', name: 'Unpaid', paid: 'unpaid', cite: '' },
]
export const leaveType = (id: string) => LEAVE_TYPES.find(t => t.id === id)

/* Breaks: 75 minutes a shift, unpaid, in four pieces, each started and stopped by the rep.
   Only the time actually taken comes off. Colours are checked for all-pairs separation. */
export type BreakId = 'rr' | 'b1' | 'b2' | 'lunch'
export interface BreakDef { id: BreakId; name: string; mins: number; c: string; earlyOk?: boolean; after?: BreakId }
export const BREAKS: BreakDef[] = [
  { id: 'rr', name: 'RR', mins: 15, c: '#2a78d6', earlyOk: true },
  { id: 'b1', name: 'Break 1', mins: 15, c: '#eb6834' },
  { id: 'b2', name: 'Break 2', mins: 15, c: '#1baf7a', after: 'b1' },
  { id: 'lunch', name: 'Lunch', mins: 30, c: '#4a3aa7' },
]
export const breakDef = (id: string) => BREAKS.find(b => b.id === id)!
export const BREAK_ALLOWANCE = BREAKS.reduce((a, b) => a + b.mins, 0)
export const BREAK_EDGE = 120     // no breaks in the first two hours (except the RR) or the last two
export const FLOOR_OUT_MAX = 2    // at most this many off the floor at once

/* Training and Meeting: paid, set by a supervisor, never touch the break allowance. */
export type AwayId = 'training' | 'meeting'
export const AWAY: { id: AwayId; name: string }[] = [
  { id: 'training', name: 'Training' },
  { id: 'meeting', name: 'Meeting' },
]
export const awayDef = (id: string) => AWAY.find(a => a.id === id)!

/* Pay. Basic, deductions and overtime are in dinars; commission in dollars; the two are
   shown apart and any combined figure states the rate it used. */
export const OT_DIVISOR = 240           // 30 days × 8 hours
export const CUR = 'JOD'
export const CUR_COMM = 'USD'
export const FX_DEFAULT = 0.709         // JOD per USD
export const COMM_DOCK_EACH = 0.1       // per live written warning
export const COMM_CAP = 0.25            // ceiling on the total docked

/* The band reached sets the rate for every deal that month, not just those above the line. */
export const DEAL_TIERS = [
  { from: 1, to: 9, rate: 30 },
  { from: 10, to: 19, rate: 40 },
  { from: 20, to: 29, rate: 50 },
  { from: 30, to: 39, rate: 60 },
  { from: 40, to: 49, rate: 70 },
  { from: 50, to: Infinity, rate: 85 },
]

export type DealType = 'IB' | 'OB' | 'Referral' | 'OCC' | 'Fish'
export const DEAL_TYPES: { id: DealType; name: string }[] = [
  { id: 'IB', name: 'IB - inbound' },
  { id: 'OB', name: 'OB - outbound' },
  { id: 'Referral', name: 'Referral' },
  { id: 'OCC', name: 'One call close' },
  { id: 'Fish', name: 'Fish' },
]
export const DAY_CAP = 10               // +1 to +10 a day
export const SPIN_TYPES: DealType[] = ['OB', 'Fish']
export const SPIN_EVERY = 5             // every 5 OB or Fish closes earns a spin

export interface Prize { name: string; short: string; cash?: number; breakMin?: number; perk?: boolean }
export const WHEEL_PRIZES: Prize[] = [
  { name: '5 JOD', short: '5', cash: 5 },
  { name: 'Extra 15 min break', short: '15 min', breakMin: 15 },
  { name: '10 JOD', short: '10', cash: 10 },
  { name: '25 JOD', short: '25', cash: 25 },
  { name: '15 JOD', short: '15', cash: 15 },
  { name: 'Lunch on the house', short: 'Lunch', perk: true },
  { name: '20 JOD', short: '20', cash: 20 },
  { name: '50 JOD', short: '50', cash: 50 },
]
export const prizeByName = (n: string) => WHEEL_PRIZES.find(p => p.name === n)

/* Conduct. Art. 28(D): dismissal without notice after two prior written notifications.
   Art. 48(A): suspension at most three days a month, employee heard first. */
export const WARN_LIMIT = 3
export const WARN_WINDOW_M = 12
export const SUSP_MAX_MONTH = 3

export type AnnTag = 'info' | 'holiday' | 'policy' | 'event' | 'urgent'
