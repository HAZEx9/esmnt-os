// Quasar · designed and built by Haze
import { describe, expect, it } from 'vitest'
import { ageWords, debtSummary, isUnsecured, validationDue, type Debt } from './debt'

const debt = (p: Partial<Debt>): Debt => ({
  id: 'x', record_id: 'r', creditor: 'Card Co', original_creditor: '', collector: '', account_type: 'Credit card', account_last4: '',
  balance: 0, monthly_payment: null, last_payment_on: null, opened_on: null, status: '', lawsuit: false,
  validation_status: 'not_sent', validation_sent_on: null, validation_reply_on: null, settlement_status: 'open', settled_amount: null, settled_on: null,
  note: '', created_by: null, created_at: '2026-12-01T00:00:00Z', ...p,
})

describe('debts', () => {
  it('knows secured from unsecured', () => {
    expect(isUnsecured('Credit card')).toBe(true)
    expect(isUnsecured('Mortgage')).toBe(false)
    expect(isUnsecured('Something new')).toBe(true)
  })
  it('gives the validation answer 30 days after the letter', () => {
    expect(validationDue('2026-12-01')).toBe('2026-12-31')
    expect(validationDue(null)).toBeNull()
  })
  it('adds up what they still owe, leaving out debts settled, paid or removed', () => {
    const s = debtSummary([
      debt({ balance: 5000, monthly_payment: 150 }), debt({ balance: 12000, account_type: 'Car loan', monthly_payment: 400 }),
      debt({ balance: 3000, settlement_status: 'settled', settled_amount: 1200 }), debt({ balance: 900, settlement_status: 'removed' }),
      debt({ balance: 2000, lawsuit: true, validation_status: 'sent' }),
    ], 4000, 2500)
    expect(s.count).toBe(3)
    expect(s.total).toBe(19000)
    expect(s.unsecured).toBe(7000)
    expect(s.payments).toBe(550)
    expect(s.saved).toBe(1800)
    expect(s.lawsuits).toBe(1)
    expect(s.awaiting).toBe(1)
    expect(s.leftOver).toBe(4000 - 2500 - 550)
  })
  it('says how old a debt is', () => {
    expect(ageWords('2025-12-07', new Date('2026-12-07T12:00:00'))).toBe('1 yr')
    expect(ageWords('2026-06-07', new Date('2026-12-07T12:00:00'))).toBe('6 mo')
    expect(ageWords(null)).toBe('')
  })
})
