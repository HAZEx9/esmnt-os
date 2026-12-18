// Quasar · designed and built by Haze
import { describe, expect, it } from 'vitest'
import { phoneCountry, phoneDisplay, spanWords, spansFrom, splitName } from './personfile'

describe('phoneCountry', () => {
  it('reads the dialling code, longest first', () => {
    expect(phoneCountry('+962 788138900')?.name).toBe('Jordan')
    expect(phoneCountry('00971 50 123 4567')?.iso).toBe('AE')
    expect(phoneCountry('+20 100 000 0000')?.iso).toBe('EG')
    expect(phoneCountry('+1 415 555 0100')?.iso).toBe('US')
  })
  it('takes a local 07 mobile as Jordan, and gives up on anything else', () => {
    expect(phoneCountry('0788138900')?.iso).toBe('JO')
    expect(phoneCountry('788138900')).toBeNull()
    expect(phoneCountry('')).toBeNull()
    expect(phoneCountry('+999 1')).toBeNull()
  })
})

describe('phoneDisplay', () => {
  it('puts a space after the code', () => {
    expect(phoneDisplay('+962788138900')).toBe('+962 788138900')
    expect(phoneDisplay('0788138900')).toBe('+962 788138900')
    expect(phoneDisplay('12345')).toBe('12345')
  })
})

describe('spanWords', () => {
  it('says spans of time in words', () => {
    expect(spanWords(20_000)).toBe('under a minute')
    expect(spanWords(4 * 60_000)).toBe('4 minutes')
    expect(spanWords(60 * 60_000)).toBe('1 hour')
    expect(spanWords(3 * 864e5)).toBe('3 days')
    expect(spanWords(90 * 864e5)).toBe('2 months')
  })
})

describe('spansFrom', () => {
  it('turns changes into stretches, current first', () => {
    const s = spansFrom({ label: 'New', at: '2026-12-01T10:00:00Z' }, [
      { label: 'Interview', at: '2026-12-03T10:00:00Z' }, { label: 'Screening', at: '2026-12-02T10:00:00Z' },
    ])
    expect(s.map(x => x.label)).toEqual(['Interview', 'Screening', 'New'])
    expect(s[0].to).toBeNull()
    expect(s[2].to).toBe('2026-12-02T10:00:00Z')
  })
})

describe('splitName', () => {
  it('splits first from the rest', () => {
    expect(splitName('Hasan Al-Darwish')).toEqual({ first: 'Hasan', last: 'Al-Darwish' })
    expect(splitName('Hasan Ali Darwish')).toEqual({ first: 'Hasan', last: 'Ali Darwish' })
    expect(splitName('Hasan')).toEqual({ first: 'Hasan', last: '' })
  })
})
