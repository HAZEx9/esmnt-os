// Quasar · designed and built by Haze
import { describe, expect, it } from 'vitest'
import type { Person } from './people'
import { dayKey, type ClockDay, type TimeCtx } from './time'
import { declared, deduction, distributableFrom, owed, pnl, retainedFrom, type PayData } from './pay'

const person = (id: string): Person => ({ id, name: id, alias: null, title: null, manager_id: null, shift_id: 'a', badge: null, email: null, phone: null, dob: null, start_date: null, note: null, payroll: null, owner: false })
const day = (d: string, inT: string | null, outT: string | null, p: Partial<ClockDay> = {}): ClockDay => ({ person_id: 'r', day: d, clock_in: inT, clock_out: outT, manual_break: 75, breaks: {}, away: {}, ...p })
function ctx(days: ClockDay[], extra: Partial<TimeCtx> = {}): TimeCtx {
  return {
    people: [person('r')], shifts: [{ id: 'a', name: 'Shift A', start_time: '16:00', end_time: '01:00', sort: 1 }],
    settings: { grace_min: 15, late_penalty: 1, fx_jod_per_usd: 0.709, hidden_groups: [] },
    days: new Map(days.map(d => [dayKey(d.person_id, d.day), d])), leave: [], holidays: [], suspensions: [], saturdays: new Set(), spins: [],
    now: new Date('2026-11-05T12:00'), ...extra,
  }
}
/* every weekday of October 2026 worked in full */
const fullOctober = () => {
  const out: ClockDay[] = []
  for (let i = 1; i <= 31; i++) { const d = `2026-10-${String(i).padStart(2, '0')}`; const w = new Date(2026, 9, i).getDay(); if (w >= 1 && w <= 5) out.push(day(d, '16:00', '01:00')) }
  return out
}
const pay = (extra: Partial<PayData> = {}): PayData => ({ base: { r: 480 }, filings: [], warnings: [], fx: 0.709, ...extra })

describe('what someone is owed', () => {
  it('a full month pays the full basic, nothing docked', () => {
    const o = owed(ctx(fullOctober()), pay(), 'r', '2026-10')
    expect(o.ded.value).toBe(0); expect(o.basePaid).toBe(480)
  })
  it('a missed scheduled day costs its 7h 45m at basic / 240', () => {
    const days = fullOctober().filter(d => d.day !== '2026-10-06')
    const d = deduction(ctx(days), 'r', '2026-10', 480)
    expect(d.sf.short).toBe(465); expect(d.sf.absent).toBe(1); expect(d.value).toBeCloseTo(15.5)
  })
  it('approved paid leave costs nothing; unpaid leave is deducted', () => {
    const days = fullOctober().filter(d => d.day !== '2026-10-06')
    const L = (type: string) => [{ id: 'l', person_id: 'r', type, from_date: '2026-10-06', to_date: '2026-10-06', days: 1, note: '', status: 'approved' as const, created_by: null, decided_by: null, created_at: '', decided_at: null }]
    expect(deduction(ctx(days, { leave: L('sick') }), 'r', '2026-10', 480).value).toBe(0)
    expect(deduction(ctx(days, { leave: L('unpaid') }), 'r', '2026-10', 480).value).toBeCloseTo(15.5)
  })
  it('overtime is valued at 125% and Sunday hours at 150%', () => {
    const days = [...fullOctober(), day('2026-10-04', '16:00', '20:00', { manual_break: 0 })]
    const o = owed(ctx(days), pay(), 'r', '2026-10')
    expect(o.ot.m150).toBe(240); expect(o.ot.v150).toBeCloseTo(4 * 2 * 1.5)
  })
  it('approved commission, less the conduct dock, converted at the stated rate', () => {
    const f = { id: 'f', person_id: 'r', period: '2026-10', deals: 10, rate_usd: 40, amount_usd: 400, label: '', status: 'approved' as const, filed_by: null, decided_by: null, created_at: '', decided_at: null }
    const w = { id: 'w', person_id: 'r', day: '2026-10-01', kind: 'written' as const, reason: '', issued_by: null, created_at: '' }
    const o = owed(ctx(fullOctober()), pay({ filings: [f], warnings: [w] }), 'r', '2026-10')
    expect(o.comm).toBe(360); expect(o.commJod).toBeCloseTo(255.24); expect(o.total).toBeCloseTo(735.24)
  })
})

describe('the books', () => {
  it('a fifth of profit is retained, the rest can be declared', () => {
    expect(retainedFrom(1000)).toBe(200); expect(distributableFrom(1000)).toBe(800)
    expect(declared({}, '2026-10', 1000)).toBe(800)
    expect(declared({ '2026-10': 5000 }, '2026-10', 1000)).toBe(800)   // never more than the pot
    expect(declared({ '2026-10': 300 }, '2026-10', 1000)).toBe(300)
    expect(retainedFrom(-50)).toBe(0)
  })
  it('wages count as cost', () => {
    const p = pnl([{ id: '1', day: '2026-10-02', kind: 'income', category: 'Client fees', vendor: '', note: '', amount_jod: 5000, created_by: null, created_at: '' }], '2026-10', 1200)
    expect(p.out).toBe(1200); expect(p.net).toBe(3800)
  })
})
