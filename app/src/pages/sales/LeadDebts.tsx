// Quasar · designed and built by Haze
import { useSales, useDebts, type SalesRecord } from '../../data/pipeline'
import {
  ACCOUNT_TYPES, BANKRUPTCY, BEST_TIMES, DEBT_STATUSES, EMPLOYMENT, HARDSHIPS, HOUSING, LANGUAGES, PROGRAMS, QUALIFICATIONS, SETTLEMENT,
  US_STATES, VALIDATION, ageWords, debtSummary, isUnsecured, validationDue, type Debt, type Program, type Qualification,
} from '../../domain/debt'
import { usd } from '../../domain/money'
import { ask, type AskField } from '../../components/Ask'
import { toast } from '../../components/Toast'
import { PFAction, PFPanel, type PFSection } from '../../components/PersonFile'

/* The debt relief side of a lead's file: who they are and their situation (Details card
   sections), every debt they carry with its validation and settlement (the Debts tab), and the
   sums (the Money tab). Amounts are in US dollars. */

const opt = (xs: string[]) => [{ value: '', label: '–' }, ...xs.map(x => ({ value: x, label: x }))]
const yn = (b: boolean | undefined) => (b ? 'yes' : 'no')
const YN = [{ value: 'no', label: 'No' }, { value: 'yes', label: 'Yes' }]
const num = (s: string) => (s.trim() === '' ? null : Math.max(0, Number(s.replace(/[^\d.]/g, '')) || 0))
const day = (s: string | null | undefined) => (s ? new Date(`${s}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '')
export const programName = (p?: Program) => PROGRAMS.find(x => x.id === p)?.name ?? ''
export const qualification = (q?: Qualification) => QUALIFICATIONS.find(x => x.id === q)

/** the Details card sections a debt relief lead adds: where they live, their situation, consent and source */
export function useLeadSections(r: SalesRecord, editable: boolean): PFSection[] {
  const sales = useSales()
  const save = (patch: Partial<SalesRecord>) => sales.updateRecord(r, patch).then(() => toast('Saved')).catch(e => toast(e.message))

  async function editAddress() {
    const v = await ask({
      title: 'Where they live', ok: 'Save',
      fields: [
        { name: 'address', label: 'Street address', value: r.address ?? '' },
        { name: 'city', label: 'City', value: r.city ?? '', pair: true },
        { name: 'state', label: 'State', type: 'select', value: r.state ?? '', options: opt(US_STATES), pair: true },
        { name: 'zip', label: 'ZIP code', value: r.zip ?? '', pair: true },
        { name: 'dob', label: 'Date of birth', type: 'date', value: r.dob ?? '', pair: true },
        { name: 'language', label: 'Language', type: 'select', value: r.language ?? '', options: opt(LANGUAGES), pair: true },
        { name: 'best_time', label: 'Best time to call', type: 'select', value: r.best_time ?? '', options: opt(BEST_TIMES), pair: true },
      ],
    })
    if (v) save({ ...v, dob: v.dob || null })
  }
  async function editSituation() {
    const v = await ask({
      title: 'Their situation', ok: 'Save',
      fields: [
        { name: 'program', label: 'Looking for', type: 'select', value: r.program ?? '', options: [{ value: '', label: '–' }, ...PROGRAMS.map(p => ({ value: p.id, label: p.name }))] },
        { name: 'employment', label: 'Work', type: 'select', value: r.employment ?? '', options: opt(EMPLOYMENT), pair: true },
        { name: 'employer', label: 'Employer', value: r.employer ?? '', pair: true },
        { name: 'monthly_income', label: 'Monthly income after tax (USD)', type: 'number', min: '0', value: r.monthly_income == null ? '' : String(r.monthly_income), pair: true },
        { name: 'monthly_expenses', label: 'Monthly living costs (USD)', type: 'number', min: '0', value: r.monthly_expenses == null ? '' : String(r.monthly_expenses), pair: true },
        { name: 'housing', label: 'Housing', type: 'select', value: r.housing ?? '', options: opt(HOUSING), pair: true },
        { name: 'hardship', label: 'Hardship', type: 'select', value: r.hardship ?? '', options: opt(HARDSHIPS), pair: true },
        { name: 'hardship_note', label: 'What happened, in their words', type: 'textarea', value: r.hardship_note ?? '' },
        { name: 'bankruptcy', label: 'Bankruptcy', type: 'select', value: r.bankruptcy ?? '', options: opt(BANKRUPTCY), pair: true },
        { name: 'prior_program', label: 'In another program before', value: r.prior_program ?? '', placeholder: 'Settlement or debt management, and with whom', pair: true },
        { name: 'qualification', label: 'Qualified?', type: 'select', value: r.qualification ?? '', options: [{ value: '', label: '–' }, ...QUALIFICATIONS.map(q => ({ value: q.id, label: q.name }))], pair: true },
        { name: 'disqualified_reason', label: 'If not, why', value: r.disqualified_reason ?? '', pair: true },
      ],
    })
    if (v) save({ ...v, program: v.program as Program, qualification: v.qualification as Qualification, monthly_income: num(v.monthly_income), monthly_expenses: num(v.monthly_expenses) })
  }
  async function editConsent() {
    const v = await ask({
      title: 'Consent and source', ok: 'Save',
      intro: 'Only tick consent when they agreed, on a recorded call or the web form, to be called or texted about debt relief.',
      fields: [
        { name: 'consent_calls', label: 'Agreed to calls', type: 'select', value: yn(r.consent_calls), options: YN, pair: true },
        { name: 'consent_sms', label: 'Agreed to texts', type: 'select', value: yn(r.consent_sms), options: YN, pair: true },
        { name: 'campaign', label: 'Campaign', value: r.campaign ?? '', placeholder: 'Ad, list or partner it came from' },
      ],
    })
    if (!v) return
    const calls = v.consent_calls === 'yes', sms = v.consent_sms === 'yes'
    const newly = (calls && !r.consent_calls) || (sms && !r.consent_sms)
    save({ consent_calls: calls, consent_sms: sms, campaign: v.campaign, consent_at: newly ? new Date().toISOString() : calls || sms ? r.consent_at ?? null : null })
  }

  const q = qualification(r.qualification)
  const money = (n: number | null | undefined) => (n == null ? null : usd(Number(n)))
  return [
    { title: 'Where they live', icon: 'person', onEdit: editable ? editAddress : undefined, fields: [
      { label: 'Street address', value: r.address, wide: true },
      { label: 'City', value: r.city }, { label: 'State', value: r.state },
      { label: 'ZIP code', value: r.zip }, { label: 'Date of birth', value: r.dob ? day(r.dob) : null },
      { label: 'Language', value: r.language }, { label: 'Best time to call', value: r.best_time },
    ] },
    { title: 'Situation', icon: 'case', onEdit: editable ? editSituation : undefined, fields: [
      { label: 'Looking for', value: programName(r.program) || null, wide: true },
      { label: 'Work', value: r.employment }, { label: 'Employer', value: r.employer },
      { label: 'Monthly income', value: money(r.monthly_income) }, { label: 'Monthly living costs', value: money(r.monthly_expenses) },
      { label: 'Housing', value: r.housing }, { label: 'Hardship', value: r.hardship },
      { label: 'In their words', value: r.hardship_note, wide: true },
      { label: 'Bankruptcy', value: r.bankruptcy }, { label: 'Program before', value: r.prior_program },
      { label: 'Qualified?', value: q ? <span className={`pfchip${q.tone ? ` ${q.tone}` : ' quiet'}`}>{q.name}</span> : null },
      { label: 'Why not', value: r.qualification === 'not_qualified' ? r.disqualified_reason : null },
    ] },
    { title: 'Consent and source', icon: 'check', onEdit: editable ? editConsent : undefined, fields: [
      { label: 'Calls', value: r.consent_calls ? 'Agreed' : 'Not given' }, { label: 'Texts', value: r.consent_sms ? 'Agreed' : 'Not given' },
      { label: 'Consent recorded', value: r.consent_at ? new Date(r.consent_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : null, wide: true },
      { label: 'Campaign', value: r.campaign, wide: true },
    ] },
  ]
}

/* ------------------------------------------------------------------ the debts */
function debtFields(d?: Partial<Debt>): AskField[] {
  return [
    { name: 'creditor', label: 'Creditor now', value: d?.creditor ?? '', required: true, placeholder: 'Who they owe today', pair: true },
    { name: 'account_type', label: 'Kind of debt', type: 'select', value: d?.account_type ?? 'Credit card', options: ACCOUNT_TYPES.map(t => ({ value: t.name, label: t.unsecured ? t.name : `${t.name} (secured or not settleable)` })), pair: true },
    { name: 'original_creditor', label: 'Original creditor', value: d?.original_creditor ?? '', placeholder: 'If it was sold or passed on', pair: true },
    { name: 'collector', label: 'Collection agency or law firm', value: d?.collector ?? '', pair: true },
    { name: 'balance', label: 'Balance (USD)', type: 'number', min: '0', value: d?.balance ? String(d.balance) : '', required: true, pair: true },
    { name: 'monthly_payment', label: 'Monthly payment (USD)', type: 'number', min: '0', value: d?.monthly_payment == null ? '' : String(d.monthly_payment), pair: true },
    { name: 'account_last4', label: 'Account, last 4 digits', value: d?.account_last4 ?? '', placeholder: '1234', pair: true },
    { name: 'status', label: 'Status', type: 'select', value: d?.status ?? '', options: opt(DEBT_STATUSES), pair: true },
    { name: 'last_payment_on', label: 'Last payment', type: 'date', value: d?.last_payment_on ?? '', pair: true },
    { name: 'opened_on', label: 'Opened', type: 'date', value: d?.opened_on ?? '', pair: true },
    { name: 'lawsuit', label: 'Being sued over it', type: 'select', value: yn(d?.lawsuit), options: YN, pair: true },
    { name: 'validation_status', label: 'Validation', type: 'select', value: d?.validation_status ?? 'not_sent', options: Object.entries(VALIDATION).map(([k, x]) => ({ value: k, label: x.name })), pair: true },
    { name: 'validation_sent_on', label: 'Validation letter sent', type: 'date', value: d?.validation_sent_on ?? '', pair: true },
    { name: 'validation_reply_on', label: 'Reply received', type: 'date', value: d?.validation_reply_on ?? '', pair: true },
    { name: 'settlement_status', label: 'Settlement', type: 'select', value: d?.settlement_status ?? 'open', options: Object.entries(SETTLEMENT).map(([k, x]) => ({ value: k, label: x.name })), pair: true },
    { name: 'settled_amount', label: 'Settled for (USD)', type: 'number', min: '0', value: d?.settled_amount == null ? '' : String(d.settled_amount), pair: true },
    { name: 'note', label: 'Note', type: 'textarea', value: d?.note ?? '' },
  ]
}
function fromForm(v: Record<string, string>): Partial<Debt> {
  return {
    creditor: v.creditor.trim(), account_type: v.account_type, original_creditor: v.original_creditor.trim(), collector: v.collector.trim(),
    balance: num(v.balance) ?? 0, monthly_payment: num(v.monthly_payment), account_last4: v.account_last4.replace(/\D/g, '').slice(-4),
    status: v.status, last_payment_on: v.last_payment_on || null, opened_on: v.opened_on || null, lawsuit: v.lawsuit === 'yes',
    validation_status: v.validation_status as Debt['validation_status'], validation_sent_on: v.validation_sent_on || null, validation_reply_on: v.validation_reply_on || null,
    settlement_status: v.settlement_status as Debt['settlement_status'], settled_amount: num(v.settled_amount),
    settled_on: v.settlement_status === 'settled' || v.settlement_status === 'paid' ? new Date().toISOString().slice(0, 10) : null, note: v.note,
  }
}
const checkDebt = (v: Record<string, string>) => (v.account_last4 && !/^\d{1,4}$/.test(v.account_last4.trim()) ? 'Only the last four digits of the account, never the full number.' : '')

export function useDebtCount(id: string) { return useDebts(id).data?.length ?? 0 }

export function DebtsPanel({ r, editable }: { r: SalesRecord; editable: boolean }) {
  const sales = useSales()
  const q = useDebts(r.id)
  const debts = q.data ?? []
  const s = debtSummary(debts, r.monthly_income ?? null, r.monthly_expenses ?? null)

  async function add() {
    const v = await ask({ title: `Add a debt for ${r.name}`, ok: 'Add debt', fields: debtFields(), validate: checkDebt })
    if (v) sales.addDebt(r.id, fromForm(v)).then(() => toast('Debt added')).catch(e => toast(e.message))
  }
  async function edit(d: Debt) {
    const v = await ask({ title: d.creditor || 'Debt', ok: 'Save', fields: debtFields(d), validate: checkDebt })
    if (v) sales.updateDebt(d, fromForm(v)).then(() => toast('Saved')).catch(e => toast(e.message))
  }
  async function remove(d: Debt) {
    if (await ask({ title: `Remove ${d.creditor || 'this debt'}?`, intro: 'Use this for a debt added by mistake. A debt they no longer owe is better marked Paid off or Removed.', ok: 'Remove', fields: [] }))
      sales.removeDebt(d).then(() => toast('Removed')).catch(e => toast(e.message))
  }
  const tone = (t?: string) => (t ? ` ${t}` : ' quiet')

  return (
    <PFPanel title="Debts" icon="money" actions={editable && <PFAction icon="docs" onClick={add}>Add a debt</PFAction>}>
      <div className="pfmoney debtsum">
        <div><small>Still owed</small><b>{usd(s.total)}</b><span>{s.count} debt{s.count === 1 ? '' : 's'}</span></div>
        <div><small>Settleable (unsecured)</small><b>{usd(s.unsecured)}</b><span>Credit cards, loans, medical, collections</span></div>
        <div><small>Monthly payments</small><b>{usd(s.payments)}</b><span>{s.dti != null ? `${Math.round(s.dti * 100)}% of their income` : 'Income not given yet'}</span></div>
        <div className={s.lawsuits ? 'bad' : ''}><small>Lawsuits</small><b>{s.lawsuits}</b><span>{s.awaiting ? `${s.awaiting} validation letter${s.awaiting === 1 ? '' : 's'} out` : 'No letters waiting'}</span></div>
      </div>
      {q.isLoading ? <div className="sk sk-card" /> : debts.length ? (
        <div className="crmtable flat">
          <table>
            <thead><tr><th>Creditor</th><th>Kind</th><th className="num">Balance</th><th>Status</th><th>Last paid</th><th>Validation</th><th>Settlement</th><th /></tr></thead>
            <tbody>
              {debts.map(d => {
                const due = d.validation_status === 'sent' ? validationDue(d.validation_sent_on) : null
                const late = due && due < new Date().toISOString().slice(0, 10)
                return (
                  <tr key={d.id} onClick={() => editable && edit(d)}>
                    <td><b>{d.creditor || '–'}</b>{d.account_last4 && <span className="muted"> ··{d.account_last4}</span>}
                      <small className="dsub">{[d.original_creditor && `from ${d.original_creditor}`, d.collector && `collector ${d.collector}`].filter(Boolean).join(' · ')}</small></td>
                    <td>{d.account_type}{!isUnsecured(d.account_type) && <small className="dsub">not settleable</small>}</td>
                    <td className="num"><b>{usd(d.balance)}</b>{d.monthly_payment ? <small className="dsub">{usd(d.monthly_payment)}/mo</small> : null}</td>
                    <td>{d.lawsuit ? <span className="pfchip bad">Sued</span> : d.status || '–'}</td>
                    <td>{d.last_payment_on ? <>{day(d.last_payment_on)}<small className="dsub">{ageWords(d.last_payment_on)} ago</small></> : '–'}</td>
                    <td><span className={`pfchip${tone(VALIDATION[d.validation_status]?.tone)}`}>{VALIDATION[d.validation_status]?.name}</span>
                      {due && <small className={`dsub${late ? ' bad' : ''}`}>{late ? 'Past' : 'Due'} {day(due)}</small>}</td>
                    <td><span className={`pfchip${tone(SETTLEMENT[d.settlement_status]?.tone)}`}>{SETTLEMENT[d.settlement_status]?.name}</span>
                      {d.settled_amount != null && <small className="dsub">for {usd(d.settled_amount)}</small>}</td>
                    <td className="dx">{editable && <button className="satbtn" onClick={e => { e.stopPropagation(); remove(d) }} aria-label={`Remove ${d.creditor}`} title="Remove">✕</button>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="bempty">No debts yet. Add each one they mention: who they owe, how much, and where it stands.</p>}
      <p className="pfnote">Validation: a collector has to answer a written request to prove the debt; the answer is expected within the 30-day validation period (FDCPA 15 U.S.C. 1692g, Regulation F 12 CFR 1006.34). Keep only the last four digits of an account.</p>
    </PFPanel>
  )
}

/** the Money tab of a debt relief lead: their budget and what settling could free up */
export function LeadMoney({ r, valueLabel }: { r: SalesRecord; valueLabel: string }) {
  const debts = useDebts(r.id).data ?? []
  const s = debtSummary(debts, r.monthly_income ?? null, r.monthly_expenses ?? null)
  return (
    <PFPanel title="Money" icon="money">
      <div className="pfmoney">
        <div><small>Monthly income</small><b>{r.monthly_income != null ? usd(Number(r.monthly_income)) : '–'}</b><span>After tax</span></div>
        <div><small>Living costs</small><b>{r.monthly_expenses != null ? usd(Number(r.monthly_expenses)) : '–'}</b><span>{r.housing || 'Housing not given'}</span></div>
        <div><small>Debt payments</small><b>{usd(s.payments)}</b><span>Minimums on {s.count} debt{s.count === 1 ? '' : 's'}</span></div>
        <div className={s.leftOver != null && s.leftOver < 0 ? 'bad' : ''}><small>Left each month</small><b>{s.leftOver != null ? usd(s.leftOver) : '–'}</b><span>Income less costs and payments</span></div>
        <div><small>Total still owed</small><b>{usd(s.total)}</b><span>{usd(s.unsecured)} of it settleable</span></div>
        <div><small>Saved by settling</small><b>{usd(s.saved)}</b><span>Balance less what it settled for</span></div>
        <div><small>Deal value</small><b>{valueLabel}</b><span>What this client is worth to us</span></div>
      </div>
    </PFPanel>
  )
}
