// Quasar · designed and built by Haze

/* Debt relief leads. The people Sales takes in are consumers in the US looking for debt
   settlement (getting unsecured debt negotiated down) or debt validation (asking a collector to
   prove a debt: the FDCPA, 15 U.S.C. 1692g, and Regulation F, 12 CFR 1006.34). This file holds
   the lists the forms pick from and the sums the file shows. Amounts are in US dollars. */

export type Program = '' | 'settlement' | 'validation' | 'both'
export type Qualification = '' | 'pending' | 'qualified' | 'not_qualified'
export type ValidationStatus = 'not_sent' | 'sent' | 'received' | 'validated' | 'not_validated'
export type SettlementStatus = 'open' | 'negotiating' | 'settled' | 'paid' | 'removed'

export interface Debt {
  id: string; record_id: string
  creditor: string; original_creditor: string; collector: string
  account_type: string; account_last4: string
  balance: number; monthly_payment: number | null
  last_payment_on: string | null; opened_on: string | null
  status: string; lawsuit: boolean
  validation_status: ValidationStatus; validation_sent_on: string | null; validation_reply_on: string | null
  settlement_status: SettlementStatus; settled_amount: number | null; settled_on: string | null
  note: string; created_by: string | null; created_at: string
}

export const PROGRAMS: { id: Program; name: string }[] = [
  { id: 'settlement', name: 'Debt settlement' }, { id: 'validation', name: 'Debt validation' }, { id: 'both', name: 'Settlement and validation' },
]
export const QUALIFICATIONS: { id: Qualification; name: string; tone?: 'ok' | 'bad' }[] = [
  { id: 'pending', name: 'Not decided yet' }, { id: 'qualified', name: 'Qualified', tone: 'ok' }, { id: 'not_qualified', name: 'Not qualified', tone: 'bad' },
]
/** the kinds of debt; settlement only works on the unsecured ones */
export const ACCOUNT_TYPES: { name: string; unsecured: boolean }[] = [
  { name: 'Credit card', unsecured: true }, { name: 'Store card', unsecured: true }, { name: 'Personal loan', unsecured: true },
  { name: 'Medical bill', unsecured: true }, { name: 'Collection account', unsecured: true }, { name: 'Payday loan', unsecured: true },
  { name: 'Private student loan', unsecured: true }, { name: 'Utility or phone', unsecured: true }, { name: 'Repossession balance', unsecured: true },
  { name: 'Federal student loan', unsecured: false }, { name: 'Car loan', unsecured: false }, { name: 'Mortgage', unsecured: false },
  { name: 'Tax debt', unsecured: false }, { name: 'Other', unsecured: true },
]
export const DEBT_STATUSES = ['Current', '30 days late', '60 days late', '90+ days late', 'Charged off', 'In collections', 'Lawsuit filed', 'Judgment']
export const HARDSHIPS = ['Job loss', 'Reduced income or hours', 'Medical bills or illness', 'Divorce or separation', 'Disability', 'Death in the family',
  'Business failure', 'Too much debt', 'Military deployment', 'Other']
export const EMPLOYMENT = ['Employed full time', 'Employed part time', 'Self-employed', 'Unemployed', 'Retired', 'Disability income', 'Student']
export const HOUSING = ['Rent', 'Own with a mortgage', 'Own outright', 'Live with family', 'Other']
export const BANKRUPTCY = ['Never', 'Filed before (discharged)', 'Filing now', 'Thinking about it']
export const LANGUAGES = ['English', 'Spanish', 'Arabic', 'Other']
export const BEST_TIMES = ['Morning', 'Afternoon', 'Evening', 'Any time']
export const VALIDATION: Record<ValidationStatus, { name: string; tone?: 'ok' | 'bad' | 'warn' }> = {
  not_sent: { name: 'Not sent' }, sent: { name: 'Letter sent', tone: 'warn' }, received: { name: 'Reply received' },
  validated: { name: 'Validated', tone: 'bad' }, not_validated: { name: 'Not validated', tone: 'ok' },
}
export const SETTLEMENT: Record<SettlementStatus, { name: string; tone?: 'ok' | 'bad' | 'warn' }> = {
  open: { name: 'Open' }, negotiating: { name: 'Negotiating', tone: 'warn' }, settled: { name: 'Settled', tone: 'ok' },
  paid: { name: 'Paid off', tone: 'ok' }, removed: { name: 'Removed', tone: 'ok' },
}
export const US_STATES = ['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD', 'MA', 'MI',
  'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV',
  'WI', 'WY', 'PR']

export const isUnsecured = (type: string) => ACCOUNT_TYPES.find(t => t.name === type)?.unsecured ?? true

/** the validation period ends 30 days after the letter reaches them; we count from the day it was sent */
export function validationDue(sentOn: string | null): string | null {
  if (!sentOn) return null
  const d = new Date(`${sentOn}T12:00:00`); d.setDate(d.getDate() + 30)
  return d.toISOString().slice(0, 10)
}

/** the sums on a lead's file */
export function debtSummary(debts: Debt[], income: number | null, expenses: number | null) {
  /* still to deal with: anything not settled, paid off or removed from their file */
  const live = debts.filter(d => d.settlement_status === 'open' || d.settlement_status === 'negotiating')
  const total = live.reduce((n, d) => n + Number(d.balance), 0)
  const unsecured = live.filter(d => isUnsecured(d.account_type)).reduce((n, d) => n + Number(d.balance), 0)
  const payments = live.reduce((n, d) => n + Number(d.monthly_payment ?? 0), 0)
  const settled = debts.filter(d => d.settlement_status === 'settled' || d.settlement_status === 'paid')
  const saved = settled.reduce((n, d) => n + Math.max(0, Number(d.balance) - Number(d.settled_amount ?? d.balance)), 0)
  const lawsuits = live.filter(d => d.lawsuit || d.status === 'Lawsuit filed' || d.status === 'Judgment').length
  const awaiting = debts.filter(d => d.validation_status === 'sent').length
  const leftOver = income != null ? income - (expenses ?? 0) - payments : null
  const dti = income ? payments / income : null
  return { count: live.length, total, unsecured, payments, saved, lawsuits, awaiting, leftOver, dti }
}

/** how old a debt is, from when it was opened or last paid */
export function ageWords(on: string | null, now = new Date()): string {
  if (!on) return ''
  const m = Math.max(0, Math.round((now.getTime() - new Date(`${on}T12:00:00`).getTime()) / (30.44 * 864e5)))
  return m < 12 ? `${m} mo` : `${Math.floor(m / 12)} yr${m >= 24 ? 's' : ''}${m % 12 ? ` ${m % 12} mo` : ''}`
}
