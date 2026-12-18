// Quasar · designed and built by Haze
import { describe, expect, it } from 'vitest'
import {
  COMPANY, checks, derive, DOC_KINDS, endingSoon, fill, GROUNDS, levelFor, missing, nextDocNo, nextEmployeeNo, nextStepFor, pages, prefill,
  slotsOf, TEMPLATES, termEnd, type HrFile,
} from './hrdocs'
import type { Person } from './people'

const rep: Person = {
  id: 'sami', name: 'Sami Haddad', alias: 'Sam', title: 'Sales agent', manager_id: null, shift_id: 'a', badge: null,
  email: 's@x.test', phone: '0790000000', dob: null, start_date: '2026-01-15', note: null, payroll: null, owner: false,
}
const file: HrFile = {
  person_id: 'sami', employee_no: 'L-0014', name_ar: 'سامي خالد محمد حداد', title_ar: 'وكيل مبيعات', department: 'المبيعات',
  id_number: '9991234567', nationality: 'أردني', address: 'عمان', contract_start: '2026-01-15', contract_end: null, probation_end: null,
  rest_day: 'الجمعة', id_doc_path: null,
}
const ctx = { person: rep, file, today: '2026-12-02', docNo: 'X-2026-001' }

describe('templates', () => {
  it('only use slots they have a field for', () => {
    for (const k of DOC_KINDS) {
      const keys = new Set(TEMPLATES[k].fields.map(f => f.key).concat('company'))
      expect(slotsOf(TEMPLATES[k].body).filter(s => !keys.has(s)), k).toEqual([])
    }
  })
  it('open with a value for every field', () => {
    for (const k of DOC_KINDS) {
      const v = prefill(k, ctx)
      expect(Object.keys(v).sort(), k).toEqual(TEMPLATES[k].fields.map(f => f.key).sort())
    }
  })
  it('give the contract its annex and consent pages, and everything else one page', () => {
    for (const k of DOC_KINDS) expect(pages(fill(k, prefill(k, ctx))).length, k).toBe(k === 'contract' ? 3 : 1)
  })
})

describe('prefill', () => {
  it('fills the contract from the HR file, pay and shift', () => {
    const v = prefill('contract', { ...ctx, salary: 450, shift: '16:00-01:00' })
    expect(v).toMatchObject({ employee_no: 'L-0014', name: 'سامي خالد محمد حداد', id_number: '9991234567', salary: '450',
      contract_end: '2026-07-14', probation_end: '2026-04-14', shift: '16:00-01:00', rest_day: 'الجمعة' })
  })
  it('suggests the next warning level and step', () => {
    expect(levelFor(0)).toBe('الإنذار الأول')
    expect(levelFor(2)).toBe('الإنذار الثالث والنهائي')
    expect(levelFor(7)).toBe('الإنذار الثالث والنهائي')
    expect(nextStepFor('تنبيه خطي')).toBe('الإنذار الأول')
    expect(nextStepFor('الإنذار الثالث والنهائي')).toContain('28/د')
    const v = prefill('warning', { ...ctx, level: 'الإنذار الثاني', warning: { category: 'التشاجر في أماكن العمل', reason: 'x', violation_day: '2026-11-30', hearing_day: '2026-12-01' } })
    expect(v).toMatchObject({ level: 'الإنذار الثاني', next_step: 'الإنذار الثالث والنهائي', violation_date: '2026-11-30', hearing_date: '2026-12-01' })
  })
  it('lists earlier warnings on a new warning, oldest first', () => {
    expect(prefill('warning', ctx).prior).toBe('لا يوجد')
    const v = prefill('warning', { ...ctx, priorWarnings: [{ no: 'W-2026-009', date: '2026-11-20' }, { no: '', date: '2026-10-02' }] })
    expect(v.prior).toBe('إنذار بتاريخ 02/10/2026، W-2026-009 بتاريخ 20/11/2026')
  })
  it('puts the two most recent warnings on a termination, oldest first', () => {
    const v = prefill('termination', { ...ctx, priorWarnings: [{ no: 'W-2026-009', date: '2026-11-20' }, { no: 'W-2026-004', date: '2026-10-02' }] })
    expect(v).toMatchObject({ w1_no: 'W-2026-004', w2_no: 'W-2026-009', ground: GROUNDS[0] })
  })
})

describe('fill', () => {
  it('reads dates dd/mm/yyyy, fills the company, and marks gaps', () => {
    const v = { ...prefill('non_renewal', ctx), employee_no: '' }
    const text = fill('non_renewal', v)
    expect(text).toContain('02/12/2026')
    expect(fill('certificate', prefill('certificate', ctx))).toContain(COMPANY.name)
    expect(text).toContain('الرقم الوظيفي: ................')
    expect(missing('non_renewal', v).map(f => f.key)).toContain('employee_no')
  })
  it('prints one certificate paragraph, and the salary only on request', () => {
    const v = { ...prefill('certificate', { ...ctx, salary: 450 }) }
    expect(fill('certificate', v)).toContain('ما زال على رأس عمله')
    expect(fill('certificate', v)).not.toContain('ديناراً')
    expect(fill('certificate', { ...v, include_salary: 'نعم' })).toContain('450 ديناراً')
    expect(fill('certificate', { ...v, cert_type: 'شهادة خبرة' })).not.toContain('ما زال')
    expect(missing('certificate', v).map(f => f.key)).not.toContain('service_end')
  })
  it('drops the prior warnings line unless the ground is 28(d)', () => {
    const v = prefill('termination', ctx)
    expect(fill('termination', v)).toContain('الإنذارات السابقة')
    expect(fill('termination', { ...v, ground: GROUNDS[2] })).not.toContain('الإنذارات السابقة')
  })
  it('splits into titles, rows, signature boxes and small print', () => {
    const [page] = pages(fill('warning', prefill('warning', ctx)))
    expect(page[0]).toEqual({ t: 'title', text: 'إنذار خطي' })
    expect(page.find(b => b.t === 'sign')).toMatchObject({ cells: [expect.arrayContaining(['مُصدر الإنذار']), expect.arrayContaining(['استلام الموظف'])] })
    expect(page.at(-1)?.t).toBe('small')
  })
})

describe('rules', () => {
  const w = (o: Record<string, string>) => checks('warning', { ...prefill('warning', ctx), ...o })
  it('wants a warning within 15 days of the violation, after a hearing', () => {
    expect(w({ violation_date: '2026-11-25', hearing_date: '2026-11-30' })).toEqual([])
    expect(w({ violation_date: '2026-11-01', hearing_date: '2026-11-30' })[0]).toContain('within 15 days')
    expect(w({ violation_date: '2026-11-25', hearing_date: '' })[0]).toContain('heard')
  })
  it('stops a failed probation letter after probation ends', () => {
    expect(checks('failed_probation', prefill('failed_probation', ctx))[0]).toContain('Probation ended')
    expect(checks('failed_probation', { ...prefill('failed_probation', ctx), date: '2026-04-01' })).toEqual([])
  })
  it('needs two warnings for 28(d)', () => {
    expect(checks('termination', prefill('termination', ctx))[0]).toContain('28(d)')
    expect(checks('termination', { ...prefill('termination', ctx), ground: GROUNDS[1] })).toEqual([])
  })
  it('signs a clearance only after service ends and pay is sent, and adds it up', () => {
    const v = derive('clearance', { ...prefill('clearance', ctx), service_end: '2026-12-02', salary_due: '300', leave_pay: '45.5', other_amount: '10', transfer_no: '1', transfer_date: '2026-12-01' })
    expect(v.total).toBe('355.5')
    expect(checks('clearance', v)[0]).toContain('after the last day')
    expect(checks('clearance', { ...v, date: '2026-12-03' })).toEqual([])
  })
  it('caps probation at three months', () => {
    expect(checks('contract', { ...prefill('contract', ctx), probation_end: '2026-05-01' })[0]).toContain('three months')
  })
})

describe('numbers and dates', () => {
  it('counts documents per kind and year', () => {
    expect(nextDocNo('warning', [{ kind: 'warning', doc_no: 'W-2026-004' }, { kind: 'warning', doc_no: 'W-2025-010' }, { kind: 'termination', doc_no: 'T-2026-020' }], '2026-12-02')).toBe('W-2026-005')
    expect(nextDocNo('contract', [], '2027-01-01')).toBe('C-2027-001')
  })
  it('hands out the next employee number', () => { expect(nextEmployeeNo([null, 'L-0009', 'X1', 'L-0002'])).toBe('L-0010') })
  it('ends a term the day before, clamped to the month', () => {
    expect(termEnd('2026-01-01', 6)).toBe('2026-06-30')
    expect(termEnd('2026-08-31', 6)).toBe('2027-02-27')
  })
  it('lists contracts ending within 30 days for people still here', () => {
    const fs = [{ ...file, contract_end: '2026-12-20' }, { ...file, person_id: 'b', contract_end: '2027-03-01' }, { ...file, person_id: 'c', contract_end: '2026-12-10' }]
    expect(endingSoon(fs, '2026-12-02', new Set(['sami', 'b'])).map(f => f.person_id)).toEqual(['sami'])
  })
})
