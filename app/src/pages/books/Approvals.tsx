// Quasar · designed and built by Haze
import { useState } from 'react'
import { useMe } from '../../lib/auth'
import { usePayAdmin } from '../../data/books'
import { useFilings } from '../../data/sales'
import { notify } from '../../data/notices'
import { periodOf, todayYmd } from '../../domain/dates'
import { usd } from '../../domain/money'
import { toast } from '../../components/Toast'
import '../../styles/ops.css'
import '../../styles/notices.css'
import { PageSkeleton } from '../../components/Skeleton'

/* Books › Approvals: commission filed by people who report to you. Only the filer's own
   manager decides, and nobody approves their own filing. */
export function Approvals() {
  const me = useMe()
  const filings = useFilings().data
  const admin = usePayAdmin()
  const [period, setPeriod] = useState(periodOf(todayYmd()))
  if (!filings || !me.person) return <PageSkeleton />

  const myId = me.person.id
  const name = (id: string | null) => me.everyone.find(p => p.id === id)?.name ?? '—'
  const managerOf = (id: string | null) => me.everyone.find(p => p.id === id)?.manager_id ?? null
  const queue = filings.filter(f => f.status === 'pending' && managerOf(f.filed_by) === myId).sort((a, b) => a.created_at.localeCompare(b.created_at))
  const decided = filings.filter(f => f.period === period && f.status !== 'pending' && managerOf(f.filed_by) === myId).sort((a, b) => (b.decided_at ?? '').localeCompare(a.decided_at ?? ''))

  async function decide(id: string, status: 'approved' | 'rejected') {
    const f = filings!.find(x => x.id === id)!
    try {
      await admin.decide(id, status, myId)
      await notify(f.person_id, `pay-${status}`, `Commission ${status}: ${usd(f.amount_usd)}`, `${f.label} - ${f.period}`, '/books/owed')
      if (f.filed_by && f.filed_by !== f.person_id) await notify(f.filed_by, `pay-${status}`, `Your commission filing was ${status}`, `${name(f.person_id)} - ${usd(f.amount_usd)} - ${f.label}`, '/books/payroll')
    } catch (e) { toast((e as Error).message) }
  }

  return (
    <div className="page wide">
      <div className="tbar">
        <div className="tdayhead"><b>Commission approvals</b><small>Commission filed by people who report to {me.person.name} lands here.</small></div>
        <label className="tpick"><span>Decided in</span><input type="month" value={period} onChange={e => e.target.value && setPeriod(e.target.value)} /></label>
      </div>
      {queue.length > 0 ? (
        <div className="tapprove">
          <h3>{queue.length} awaiting your approval - {usd(queue.reduce((a, f) => a + Number(f.amount_usd), 0))}</h3>
          {queue.map(f => (
            <div key={f.id} className="qrow">
              <span className="qwho"><b>{name(f.person_id)} - {usd(f.amount_usd)}</b><small>{f.label} - {f.period} - filed by {name(f.filed_by)}</small></span>
              <button className="btn mini" onClick={() => decide(f.id, 'approved')}>Approve</button>
              <button className="btn ghost mini" onClick={() => decide(f.id, 'rejected')}>Reject</button>
            </div>
          ))}
        </div>
      ) : <p className="tnote" style={{ marginTop: 0 }}>Nothing is waiting on you right now.</p>}
      <div className="tscroll">
        <table className="tsheet">
          <thead><tr><th>Person</th><th>Commission</th><th>Status</th><th>Filed by</th><th className="num">Amount</th></tr></thead>
          <tbody>
            {decided.length ? decided.map(f => (
              <tr key={f.id}><td>{name(f.person_id)}</td><td>{f.label}</td><td><span className={`st ${f.status}`}>{f.status}</span></td><td>{name(f.filed_by)}</td><td className="num money">{usd(f.amount_usd)}</td></tr>
            )) : <tr><td colSpan={5} style={{ color: 'var(--mute)' }}>Nothing decided for {period} yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
