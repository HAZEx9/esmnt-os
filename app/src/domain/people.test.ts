// Quasar · designed and built by Haze
import { describe, expect, it } from 'vitest'
import { canFilePay, hasFullAccess, isSupervisor, toDbPatch, withAlias, type Person } from './people'

const p = (id: string, extra: Partial<Person> = {}): Person => ({
  id, name: id, alias: null, title: null, manager_id: null, shift_id: null, badge: null,
  email: null, phone: null, dob: null, start_date: null, note: null, payroll: null, owner: false, ...extra,
})

describe('permissions', () => {
  const people = [
    p('hamzeh', { owner: true }), p('hasan', { owner: true }),
    p('lead'), p('rep', { manager_id: 'lead' }), p('clerk', { payroll: true }), p('rep2', { manager_id: 'hamzeh' }),
  ]
  it('owners supervise with nobody under them', () => expect(isSupervisor(people, 'hasan')).toBe(true))
  it('someone with reports supervises', () => expect(isSupervisor(people, 'lead')).toBe(true))
  it('a rep does not', () => expect(isSupervisor(people, 'rep')).toBe(false))
  it('payroll flag grants filing without reports', () => expect(canFilePay(people, 'clerk')).toBe(true))
  it('unset payroll follows supervision', () => expect(canFilePay(people, 'lead')).toBe(true))
  it('an explicit false denies filing', () => expect(canFilePay([...people, p('x', { payroll: false })], 'x')).toBe(false))
  it('full access for supervisors and payroll, not reps', () => {
    expect(hasFullAccess(people, 'clerk')).toBe(true)
    expect(hasFullAccess(people, 'rep')).toBe(false)
  })
})

describe('aliases come first', () => {
  const row = { ...p('hamzeh'), name: 'Hamza Al-Yousef', alias: 'Harrison Adam' }
  it('shows the alias and keeps the real name for HR', () => {
    const s = withAlias(row)
    expect(s.name).toBe('Harrison Adam')
    expect(s.real_name).toBe('Hamza Al-Yousef')
    expect(withAlias(s).name).toBe('Harrison Adam')
  })
  it('shows the real name when there is no alias', () => {
    expect(withAlias({ ...row, alias: '  ' }).name).toBe('Hamza Al-Yousef')
  })
  it('writes the real name to people.name and never the shown name', () => {
    expect(toDbPatch({ name: 'Harrison Adam', alias: 'H' })).toEqual({ alias: 'H' })
    expect(toDbPatch({ real_name: 'Hamza' })).toEqual({ name: 'Hamza' })
  })
})
