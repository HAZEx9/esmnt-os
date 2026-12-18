// Quasar · designed and built by Haze
import { describe, expect, it } from 'vitest'
import { ageOn, completeness, findDupes, nextStage, pathSoFar, toStage } from './applicants'

const app = (id: string, email: string | null, phone: string | null, national_id: string | null) => ({ id, email, phone, national_id })

describe('duplicates', () => {
  const me = app('a', 'Tala@Mail.com ', '0791234567', '9981012345')
  it('matches email ignoring case and spaces', () => {
    expect(findDupes(me, [me, app('b', 'tala@mail.com', null, null)])).toEqual([{ app: app('b', 'tala@mail.com', null, null), on: ['email'] }])
  })
  it('matches the same mobile written with a country code', () => {
    expect(findDupes(me, [app('c', null, '+962 79 123 4567', null)])[0].on).toEqual(['phone'])
    expect(findDupes(me, [app('c', null, '00962791234567', null)])[0].on).toEqual(['phone'])
  })
  it('matches national ID and reports every field that matched', () => {
    expect(findDupes(me, [app('d', 'tala@mail.com', null, '998 101 2345')])[0].on).toEqual(['email', 'national_id'])
  })
  it('never matches on blanks or on itself', () => {
    expect(findDupes(app('e', null, '', null), [app('e', null, null, null), app('f', null, '', null)])).toEqual([])
  })
})

describe('age', () => {
  it('counts whole years, turning on the birthday', () => {
    expect(ageOn('2004-11-04', new Date(2026, 10, 3))).toBe(21)
    expect(ageOn('2004-11-04', new Date(2026, 10, 4))).toBe(22)
    expect(ageOn(null)).toBeNull()
  })
})

describe('stages', () => {
  it('maps the stages from before the applicant card', () => {
    expect(toStage('applied')).toBe('new')
    expect(toStage('offer')).toBe('onboarding')
    expect(toStage('hired')).toBe('employed')
    expect(toStage('mgmt_review')).toBe('mgmt_review')
  })
  it('walks the path and stops at the end or once rejected', () => {
    expect(nextStage('new')).toBe('recruiter_review')
    expect(nextStage('onboarding')).toBe('employed')
    expect(nextStage('employed')).toBeNull()
    expect(nextStage('rejected')).toBeNull()
  })
  it('lists the path so far from stage changes, oldest first', () => {
    expect(pathSoFar([
      { kind: 'stage', to_stage: 'mgmt_review', created_at: '2026-10-02' },
      { kind: 'note', to_stage: null, created_at: '2026-10-03' },
      { kind: 'stage', to_stage: 'recruiter_review', created_at: '2026-10-01' },
    ])).toEqual(['new', 'recruiter_review', 'mgmt_review'])
  })
})

describe('completeness', () => {
  it('counts the five parts of a file', () => {
    const c = completeness({ photo_path: 'p', resume_path: null, recording_path: 'r', national_id: ' ' }, true)
    expect([c.done, c.of]).toEqual([3, 5])
  })
})
