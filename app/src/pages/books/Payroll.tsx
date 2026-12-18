// Quasar · designed and built by Haze
import { useState } from 'react'
import { useMe } from '../../lib/auth'
import { useFloorCtx, usePayAdmin, usePayData } from '../../data/books'
import { useDeals } from '../../data/sales'
import { notify } from '../../data/notices'
import { COMM_CAP, CUR, CUR_COMM } from '../../domain/constants'
import { daysInMonth, dur, pad2, periodOf, todayYmd } from '../../domain/dates'
import { money, pct, usd } from '../../domain/money'
import { deduction } from '../../domain/pay'
import { commDockPct, commissionFor, dealRate, dealsInMonth, nextTier, strikeCount, tierFor, tierLabel } from '../../domain/sales'
import { expectedDayMin } from '../../domain/time'
import { ask } from '../../components/Ask'
import { toast } from '../../components/Toast'
import '../../styles/ops.css'
import { PageSkeleton } from '../../components/Skeleton'

/* Books › Payroll: set basic pay and file commission. Filing is an explicit right, granted
   in HR; approval runs up the chart from whoever filed. */
export function Payroll() {
  const me = useMe()
  const [pid, setPid] = useState(me.everyone.find(p => p.id !== me.person?.id)?.id ?? me.person?.id ?? '')
  const [period, setPeriod] = useState(periodOf(todayYmd()))
  const [y, m] = period.split('-').map(Number)
  const ctx = useFloorCtx(`${period}-01`, `${period}-${pad2(daysInMonth(y, m - 1))}`, me.can.filePay)
  const pay = usePayData()
  const deals = useDeals().data ?? []
  const admin = usePayAdmin()
  const [dealsTyped, setDealsTyped] = useState<string | null>(null)

  if (!me.can.filePay) return <div className="page"><div className="page-head"><div><h1>Payroll</h1></div></div><div className="card muted">You do not have the payroll right. A supervisor grants it in HR.</div></div>
  if (!ctx || !pay || !me.person) return <PageSkeleton />

  const person = me.everyone.find(p => p.id === pid)
  const myManager = me.everyone.find(p => p.id === me.person!.manager_id)
  const filed = pay.filings.find(f => f.person_id === pid && f.period === period)
  const logged = dealsInMonth(deals, pid, period)
  const n = Math.max(0, Math.floor(Number(dealsTyped ?? (filed ? filed.deals : logged || '')) || 0))
  const nx = nextTier(n), t = tierFor(n)
  const d = deduction(ctx, pid, period, pay.base[pid] ?? 0), sf = d.sf
  const dp = commDockPct(pay.warnings, pid, ctx.now), strikes = strikeCount(pay.warnings, pid, ctx.now)
  const rows = pay.filings.filter(f => f.person_id === pid && f.period === period)
  const name = (id: string | null) => me.everyone.find(p => p.id === id)?.name ?? '—'

  async function fileIt() {
    if (!person) return
    if (!n) { toast(`Enter the number of cleared deals for ${person.name}.`); return }
    const amt = commissionFor(n), rate = dealRate(n)
    if (filed && !await ask({ title: 'Replace the filing?', ok: 'Replace it', fields: [], intro: `${person.name} already has ${filed.deals} deals filed for ${period} (${usd(filed.amount_usd)}, ${filed.status}).\n\nReplace it with ${n} deals, ${usd(amt)}? It goes back for approval.` })) return
    /* conduct docks a share of commission, so the filing goes in whole and the deduction lands on what is owed */
    if (dp && !await ask({ title: 'Conduct deduction', ok: 'File it', fields: [], intro: `${person.name} has ${strikes} live warning${strikes === 1 ? '' : 's'}, so ${pct(dp)} is docked from commission while ${strikes === 1 ? 'it stands' : 'they stand'}.\n\nFile ${usd(amt)} for ${n} deals?\n${usd(amt * dp)} comes off, leaving ${usd(amt - amt * dp)} owed.\n\nThe deduction is capped at ${pct(COMM_CAP)} however long the record.` })) return
    const approver = me.person!.manager_id
    const status = approver ? 'pending' : 'approved'
    try {
      await admin.file({ person_id: pid, period, deals: n, rate_usd: rate, amount_usd: amt, label: `${n} cleared deals at ${usd(rate)}`, status, filed_by: me.person!.id }, filed?.id)
      if (approver) {
        await notify(approver, 'pay-request', `Commission to approve: ${person.name} - ${usd(amt)}`, `${n} cleared deals at ${usd(rate)} - ${period}`, '/books/approvals')
        toast(`Filed. ${name(approver)} approves it before it counts as owed.`)
      } else {
        await notify(pid, 'pay-approved', `Commission approved: ${usd(amt)}`, `${n} cleared deals at ${usd(rate)} - ${period}`, '/books/owed')
        toast('Filed and approved.')
      }
      setDealsTyped(null)
    } catch (e) { toast((e as Error).message) }
  }

  return (
    <div className="page wide">
      <div className="tbar">
        <div className="tdayhead"><b>Payroll</b><small>{person?.name}, {period}</small></div>
        <label className="tpick"><span>Person</span><select value={pid} onChange={e => { setPid(e.target.value); setDealsTyped(null) }}>{me.people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="tpick"><span>Month</span><input type="month" value={period} onChange={e => { if (e.target.value) { setPeriod(e.target.value); setDealsTyped(null) } }} /></label>
        <label className="tpick"><span>Basic pay ({CUR} / month)</span>
          <input type="number" min={0} step={1} key={`${pid}-${pay.base[pid] ?? ''}`} defaultValue={pay.base[pid] ?? ''}
            onBlur={e => { const v = Math.max(0, +e.target.value || 0); if (v !== (pay.base[pid] ?? 0)) admin.setBase(pid, v, me.person!.name).catch(err => toast(err.message)) }} /></label>
        <div className="tchips">
          <span className="chip">Scheduled <b>{dur(sf.scheduled)}</b></span>
          <span className="chip">Paid leave <b>{dur(sf.covered)}</b></span>
          {sf.suspended > 0 && <span className="chip">Suspended <b>{sf.suspended}d off roster</b></span>}
          <span className={`chip${sf.short ? ' warn' : ' good'}`}>Not worked <b>{dur(sf.short)}</b></span>
          <span className={`chip${d.value ? ' bad' : ''}`}>Deduction <b>{money(d.value)}</b></span>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <label className="tpick"><span>Cleared deals in {period}</span><input type="number" min={0} value={dealsTyped ?? (filed ? filed.deals : logged || '')} onChange={e => setDealsTyped(e.target.value)} /></label>
          <button className="btn" onClick={fileIt}>File commission</button>
        </div>
        <p className="tnote">{logged ? <>{person?.name} closed <b>{logged}</b> deal{logged === 1 ? '' : 's'} in Plus for {period}.{filed && filed.deals !== logged && <b> The filing says {filed.deals}.</b>}</> : `Nothing closed in Plus for ${period}.`}</p>
        <p className="tnote">{n ? `${n} deal${n === 1 ? '' : 's'} falls in the ${tierLabel(t!)} band, so every deal in the month pays ${usd(t!.rate)} - ${usd(commissionFor(n))} in total.` : 'No deals, no commission.'}{nx && n ? <> <b>{nx.from - n} more</b> would lift the whole month to {usd(nx.rate)} a deal, worth {usd(commissionFor(nx.from))}.</> : null}</p>
      </div>

      <div className="tscroll">
        <table className="tsheet">
          <thead><tr><th>Commission</th><th>Status</th><th>Filed by</th><th>Approver</th><th className="num">Amount</th><th></th></tr></thead>
          <tbody>
            {rows.length ? rows.map(f => {
              const filer = me.everyone.find(p => p.id === f.filed_by)
              return (
                <tr key={f.id}>
                  <td>{f.label}</td><td><span className={`st ${f.status}`}>{f.status}</span></td><td>{name(f.filed_by)}</td>
                  <td>{filer?.manager_id ? name(filer.manager_id) : 'top of chart'}</td><td className="num money">{usd(f.amount_usd)}</td>
                  <td>{f.status === 'pending' && f.filed_by === me.person!.id && <button className="satbtn" onClick={() => admin.withdraw(f.id).catch(e => toast(e.message))}>withdraw</button>}</td>
                </tr>
              )
            }) : <tr><td colSpan={6} style={{ color: 'var(--mute)' }}>Nothing filed for {period}.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="tnote">
        {myManager ? <>Commission you file goes to <b>{myManager.name}</b> for approval before it counts.</> : 'You are at the top of the chart, so what you file is approved as it is filed.'}<br />
        Basic pay is reduced by {money(d.value)} this month for {dur(sf.short)} of scheduled time not worked, against a full day of {dur(expectedDayMin(ctx, pid))}. Approved paid leave costs nothing; unpaid leave is deducted.<br />
        Commission is set by the deal table and paid in {CUR_COMM}; basic pay, overtime and deductions are in {CUR}.
        {dp > 0 && <><br /><b>Conduct deduction:</b> {person?.name} has {strikes} live warning{strikes === 1 ? '' : 's'}, so <b>{pct(dp)}</b> comes off the commission. File the full amount - the deduction is applied to what is owed, and never takes more than {pct(COMM_CAP)}.</>}
      </p>
    </div>
  )
}
