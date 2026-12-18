import { describe, expect, it } from 'vitest'
import { callCheck } from './tcpa'

// 2026-12-08 18:00 UTC = 1 PM New York, 12 PM Chicago, 10 AM Los Angeles, 8 AM Honolulu
const noon = new Date('2026-12-08T18:00:00Z')
// 2026-12-09 03:30 UTC = 10:30 PM New York, 7:30 PM Los Angeles
const lateEast = new Date('2026-12-09T03:30:00Z')

describe('callCheck', () => {
  it('allows a consenting lead inside 8 AM to 9 PM their time', () => {
    expect(callCheck({ state: 'TX', consent_calls: true, consent_sms: true }, noon)).toMatchObject({ call: true, text: true, reason: '' })
  })
  it('refuses without call consent, whatever the time', () => {
    const c = callCheck({ state: 'CA', consent_calls: false, consent_sms: true }, noon)
    expect(c.call).toBe(false)
    expect(c.text).toBe(true)
    expect(c.reason).toMatch(/not agreed to be called/)
  })
  it('refuses after 9 PM in the lead state', () => {
    expect(callCheck({ state: 'NY', consent_calls: true }, lateEast).call).toBe(false)
    expect(callCheck({ state: 'CA', consent_calls: true }, lateEast).call).toBe(true)
  })
  it('holds a two-zone state to both zones', () => {
    // 2026-12-08 14:30 UTC = 9:30 AM New York, 8:30 AM Chicago: TN spans both, so it is fine
    expect(callCheck({ state: 'TN', consent_calls: true }, new Date('2026-12-08T14:30:00Z')).call).toBe(true)
    // 2026-12-09 02:30 UTC = 9:30 PM New York, 8:30 PM Chicago: closed in the eastern part
    expect(callCheck({ state: 'TN', consent_calls: true }, new Date('2026-12-09T02:30:00Z')).call).toBe(false)
  })
  it('with no state, uses the window safe across the lower 48', () => {
    expect(callCheck({ state: '', consent_calls: true }, noon).call).toBe(true)
    // 1 PM UTC = 8 AM New York but 5 AM Los Angeles
    expect(callCheck({ state: null, consent_calls: true }, new Date('2026-12-08T13:00:00Z')).call).toBe(false)
  })
})
