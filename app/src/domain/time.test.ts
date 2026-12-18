// Quasar · designed and built by Haze
import { describe, expect, it } from 'vitest'
import type { Person } from './people'
import { activeDate, dayCalc, dayKey, expectedDayMin, lateBy, punchDate, shiftDateNow, whyNoBreak, weekWorked, type ClockDay, type TimeCtx } from './time'

const person = (id: string, shift = 'a'): Person => ({
  id, name: id, alias: null, title: null, manager_id: null, shift_id: shift, badge: null,
  email: null, phone: null, dob: null, start_date: null, note: null, payroll: null, owner: false,
})
const day = (pid: string, d: string, p: Partial<ClockDay> = {}): ClockDay => ({
  person_id: pid, day: d, clock_in: null, clock_out: null, manual_break: 75, breaks: {}, away: {}, ...p,
})
function ctx(now: string, days: ClockDay[] = [], extra: Partial<TimeCtx> = {}): TimeCtx {
  return {
    people: [person('a1'), person('a2'), person('a3'), person('c1', 'c')],
    shifts: [
      { id: 'a', name: 'Shift A', start_time: '16:00', end_time: '01:00', sort: 1 },
      { id: 'c', name: 'Shift C', start_time: '20:00', end_time: '05:00', sort: 3 },
    ],
    settings: { grace_min: 15, late_penalty: 1, fx_jod_per_usd: 0.709, hidden_groups: [] },
    days: new Map(days.map(d => [dayKey(d.person_id, d.day), d])),
    leave: [], holidays: [], suspensions: [], saturdays: new Set(), spins: [],
    now: new Date(now), ...extra,
  }
}

describe('the working day', () => {
  it('a full shift less the 75 minute allowance is 7h 45m', () => {
    expect(expectedDayMin(ctx('2026-10-05T17:00'), 'a1')).toBe(465)
  })
  it('crosses midnight and deducts the manual break when no breaks were logged', () => {
    const c = dayCalc(ctx('2026-10-06T10:00', [day('a1', '2026-10-05', { clock_in: '16:00', clock_out: '01:00' })]), 'a1', '2026-10-05')
    expect(c.span).toBe(540); expect(c.worked).toBe(465); expect(c.ot).toBe(0)
  })
  it('deducts only the break time actually taken', () => {
    const c = dayCalc(ctx('2026-10-06T10:00', [day('a1', '2026-10-05', { clock_in: '16:00', clock_out: '01:00', breaks: { rr: { used: 10, since: null }, lunch: { used: 30, since: null } } })]), 'a1', '2026-10-05')
    expect(c.taken).toBe(40); expect(c.worked).toBe(500); expect(c.ot).toBe(20); expect(c.rate).toBe(1.25)
  })
  it('every hour on the weekly holiday is at 150%', () => {
    const c = dayCalc(ctx('2026-10-05T10:00', [day('a1', '2026-10-04', { clock_in: '16:00', clock_out: '20:00', manual_break: 0 })]), 'a1', '2026-10-04')
    expect(c.rest).toBe(true); expect(c.ot).toBe(240); expect(c.rate).toBe(1.5)
  })
  it('won break minutes come off the unpaid deduction on the next finished shift', () => {
    const t = ctx('2026-10-07T10:00', [day('a1', '2026-10-05', { clock_in: '16:00', clock_out: '01:00' })],
      { spins: [{ id: 's', person_id: 'a1', prize: 'Extra 15 min break', created_at: '2026-10-05T12:00:00' }] })
    expect(dayCalc(t, 'a1', '2026-10-05').worked).toBe(480)
  })
  it('sums the week Sunday to Saturday', () => {
    const t = ctx('2026-10-10T10:00', [
      day('a1', '2026-10-05', { clock_in: '16:00', clock_out: '01:00' }),
      day('a1', '2026-10-06', { clock_in: '16:00', clock_out: '01:00' }),
    ])
    expect(weekWorked(t, 'a1', '2026-10-07')).toBe(930)
  })
})

describe('which date a punch belongs to', () => {
  it('an evening shift in the small hours belongs to yesterday', () => {
    expect(shiftDateNow(ctx('2026-10-06T02:00'), 'c1')).toBe('2026-10-05')
  })
  it('an open shift from last night wins', () => {
    const t = ctx('2026-10-06T13:00', [day('a1', '2026-10-05', { clock_in: '16:00' })])
    expect(punchDate(t, 'a1')).toBe('2026-10-05')
    expect(activeDate(t, 'a1')).toBe('2026-10-05')
  })
})

describe('lateness', () => {
  it('inside the grace period is not late', () => {
    expect(lateBy(ctx('2026-10-05T17:00', [day('a1', '2026-10-05', { clock_in: '16:15' })]), 'a1', '2026-10-05')).toBe(0)
  })
  it('past the grace period counts every minute from the start', () => {
    expect(lateBy(ctx('2026-10-05T17:00', [day('a1', '2026-10-05', { clock_in: '16:20' })]), 'a1', '2026-10-05')).toBe(20)
  })
  it('an early punch for an overnight shift is not late', () => {
    expect(lateBy(ctx('2026-10-05T21:00', [day('c1', '2026-10-05', { clock_in: '19:50' })]), 'c1', '2026-10-05')).toBe(0)
  })
})

describe('break rules', () => {
  const on = (pid: string, p: Partial<ClockDay> = {}) => day(pid, '2026-10-05', { clock_in: '16:00', ...p })
  it('only the RR in the first two hours', () => {
    const t = ctx('2026-10-05T17:00', [on('a1')])
    expect(whyNoBreak(t, 'a1', 'rr')).toBe('')
    expect(whyNoBreak(t, 'a1', 'b1')).toMatch(/Only the RR/)
  })
  it('nothing in the last two hours', () => {
    expect(whyNoBreak(ctx('2026-10-05T23:30', [on('a1')]), 'a1', 'lunch')).toMatch(/last two hours/)
  })
  it('Break 2 waits for the whole of Break 1', () => {
    const t = ctx('2026-10-05T19:00', [on('a1', { breaks: { b1: { used: 10, since: null } } })])
    expect(whyNoBreak(t, 'a1', 'b2')).toMatch(/Break 1 comes first. 5 of its 15/)
  })
  it('at most two off the floor at once', () => {
    const t = ctx('2026-10-05T19:00', [
      on('a1'),
      on('a2', { breaks: { lunch: { used: 0, since: '18:50' } } }),
      on('a3', { breaks: { rr: { used: 0, since: '18:55' } } }),
    ])
    expect(whyNoBreak(t, 'a1', 'b1')).toMatch(/Only 2 off the floor/)
  })
  it('one break at a time, and a running one can always be stopped', () => {
    const t = ctx('2026-10-05T19:00', [on('a1', { breaks: { lunch: { used: 0, since: '18:50' } } })])
    expect(whyNoBreak(t, 'a1', 'b1')).toBe('One break at a time.')
    expect(whyNoBreak(t, 'a1', 'lunch')).toBe('')
  })
})

describe('running time', () => {
  it('a start a moment ahead of the screen clock is zero, not a whole day', async () => {
    const { since } = await import('./dates')
    expect(since('01:41', new Date('2026-10-06T01:40:30'))).toBe(0)
  })
  it('a stretch over midnight still counts', async () => {
    const { since } = await import('./dates')
    expect(since('23:50', new Date('2026-10-06T00:10:00'))).toBe(20)
  })
})

describe('leave balances', () => {
  it('14 days, 21 after five years, pro rata in the first', async () => {
    const { annualEntitlement } = await import('./time')
    const p = (start: string | null) => ({ ...person('x'), start_date: start })
    expect(annualEntitlement(p(null), 2026).days).toBe(14)
    expect(annualEntitlement(p('2020-03-01'), 2026).days).toBe(21)
    expect(annualEntitlement(p('2026-07-01'), 2026).days).toBe(7.1)
  })
  it('every late arrival costs the penalty hours', async () => {
    const { latePenaltyDays } = await import('./time')
    const t = ctx('2026-10-10T10:00', [
      day('a1', '2026-10-05', { clock_in: '16:30' }), day('a1', '2026-10-06', { clock_in: '16:05' }), day('a1', '2026-10-07', { clock_in: '17:00' }),
    ])
    expect(latePenaltyDays(t, 'a1', 2026)).toEqual({ hours: 2, days: 0.25 })
  })
})
