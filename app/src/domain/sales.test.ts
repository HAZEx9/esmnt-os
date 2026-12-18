// Quasar · designed and built by Haze
import { describe, expect, it } from 'vitest'
import { commDockPct, commissionFor, nextTier, spinsEarned, tierFor, type Deal, type Warning } from './sales'

const deal = (pid: string, type: Deal['type']): Deal => ({ id: Math.random().toString(), person_id: pid, day: '2026-10-05', nth: 1, deal_ref: Math.random().toString(), client: 'c', title: '', type, fished_from: null, note: '', tags: [], gif: '', created_at: '' })

describe('commission bands', () => {
  it('the band reached pays every deal that month', () => {
    expect(commissionFor(9)).toBe(270)
    expect(commissionFor(10)).toBe(400)   // the published target
    expect(commissionFor(50)).toBe(4250)
  })
  it('no deals, no band', () => { expect(tierFor(0)).toBeNull(); expect(commissionFor(0)).toBe(0) })
  it('names the next band', () => { expect(nextTier(9)?.rate).toBe(40); expect(nextTier(55)).toBeNull() })
})
describe('spins', () => {
  it('every five OB or Fish closes earn one; others do not count', () => {
    const ds = [...Array(4)].map(() => deal('a', 'OB')).concat(deal('a', 'Fish'), deal('a', 'IB'), deal('a', 'Referral'))
    expect(spinsEarned(ds, 'a')).toBe(1)
  })
})
describe('conduct dock', () => {
  const w = (day: string, kind: Warning['kind'] = 'written'): Warning => ({ id: day + kind, person_id: 'a', day, kind, reason: '', issued_by: null, created_at: '' })
  const now = new Date('2026-10-06T12:00')
  it('10% per live written warning, capped at 25%', () => {
    expect(commDockPct([w('2026-09-01')], 'a', now)).toBe(0.1)
    expect(commDockPct([w('2026-09-01'), w('2026-09-02'), w('2026-09-03')], 'a', now)).toBe(0.25)
  })
  it('verbal warnings and ones older than a year do not count', () => {
    expect(commDockPct([w('2026-09-01', 'verbal'), w('2025-09-01')], 'a', now)).toBe(0)
  })
})
