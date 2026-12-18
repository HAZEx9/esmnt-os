// Quasar · designed and built by Haze
import { useState } from 'react'
import { SWITCHES } from '../../domain/switches'
import { useMe } from '../../lib/auth'
import { useFloorCtx, usePayData } from '../../data/books'
import { COMM_CAP, CUR_COMM, OT_DIVISOR } from '../../domain/constants'
import { daysInMonth, dur, pad2, periodOf, todayYmd } from '../../domain/dates'
import { money, pct, usd } from '../../domain/money'
import { owed } from '../../domain/pay'
import { strikeCount } from '../../domain/sales'
import { expectedDayMin } from '../../domain/time'
import { PersonPick } from '../../components/PersonPick'
import '../../styles/ops.css'
import { PageSkeleton } from '../../components/Skeleton'

const range = (period: string) => { const [y, m] = period.split('-').map(Number); return [`${period}-01`, `${period}-${pad2(daysInMonth(y, m - 1))}`] }

/* Books › What you are owed: basic, overtime, wheel winnings and approved commission, for a
   month, with the reasons behind each figure. */
export function Owed() {
  const me = useMe()
  const [pid, setPid] = useState(me.person?.id ?? '')
  const [period, setPeriod] = useState(periodOf(todayYmd()))
  const [from, to] = range(period)
  const ctx = useFloorCtx(from, to)
  const pay = usePayData()
  if (!ctx || !pay) return <PageSkeleton />

  const w = owed(ctx, pay, pid, period)
  const filed = pay.filings.find(f => f.person_id === pid && f.period === period)
  const strikes = strikeCount(pay.warnings, pid, ctx.now)
  const rows = pay.filings.filter(f => f.person_id === pid && f.period === period)
  const name = (id: string | null) => me.everyone.find(p => p.id === id)?.name ?? '—'

  return (
    <div className="page wide">
      <div className="tbar">
        <div className="tdayhead"><b>What you are owed</b><small>{name(pid)}, {period}</small></div>
        <PersonPick value={pid} onChange={setPid} />
        <label className="tpick"><span>Month</span><input type="month" value={period} onChange={e => e.target.value && setPeriod(e.target.value)} /></label>
      </div>
      <div className="tbal">
        <div className="bal"><b>Owed for {period}</b>
          <div className="big owed money">{money(w.jod)}{w.comm > 0 && <><br />+ {usd(w.comm)}</>}</div>
          <small>{money(w.basePaid)} basic{w.ot.v125 + w.ot.v150 ? ` + ${money(w.ot.v125 + w.ot.v150)} overtime` : ''}{w.prize ? ` + ${money(w.prize)} won` : ''}{w.comm ? `, and ${usd(w.comm)} commission` : ''}</small>
          {w.comm > 0 && <cite>{money(w.total)} all in, at {pay.fx} JOD to the dollar</cite>}
          {w.pending > 0 && <cite>{usd(w.pending)} more awaiting approval</cite>}
        </div>
        <div className="bal"><b>Basic pay</b><div className="big money">{money(w.basePaid)}</div>
          <small>{w.base ? `${money(w.base)} per month${w.ded.value ? `, less ${money(w.ded.value)} for ${dur(w.ded.sf.short)} of scheduled time not worked` : '. Full hours worked.'}` : 'Not set yet - payroll sets this in Books › Payroll.'}</small>
          {w.ded.sf.absent > 0 && <cite>{w.ded.sf.absent} scheduled day{w.ded.sf.absent === 1 ? '' : 's'} with nothing recorded</cite>}
        </div>
        <div className="bal"><b>Commission</b><div className="big money">{usd(w.comm)}</div>
          <small>{filed ? `${filed.deals} cleared deal${filed.deals === 1 ? '' : 's'} at ${usd(filed.rate_usd)} each${filed.status === 'approved' ? '.' : ` - ${filed.status}.`}` : 'Approved this month.'}{w.commDock ? ` ${usd(w.commGross)} earned, less ${usd(w.commDock)} docked.` : ''}</small>
          <cite>{w.commDock ? `${pct(w.dockPct)} docked for ${strikes} live warning${strikes === 1 ? '' : 's'} - the cap is ${pct(COMM_CAP)}` : `Paid in ${CUR_COMM} on cleared deals`}</cite>
        </div>
        {(SWITCHES.wheel || w.prize > 0) && <div className="bal"><b>Wheel winnings</b><div className="big money">{money(w.prize)}</div>
          <small>{w.prizeWins.length ? `${w.prizeWins.map(s => s.prize).join(', ')}.` : 'Nothing won this month.'}</small>
          <cite>Paid with this month&rsquo;s wages</cite>
        </div>}
        <div className="bal"><b>Overtime</b><div className="big money">{money(w.ot.v125 + w.ot.v150)}</div>
          <small>{dur(w.ot.m125)} at 125%, {dur(w.ot.m150)} at 150%.</small>
          <cite>Art. 59. Hourly = basic / {OT_DIVISOR}</cite>
        </div>
      </div>
      <div className="tscroll">
        <table className="tsheet">
          <thead><tr><th>Commission</th><th className="num">Deals</th><th>Status</th><th>Filed by</th><th className="num">Amount</th></tr></thead>
          <tbody>
            {rows.length ? rows.map(f => (
              <tr key={f.id}><td>{f.label}</td><td className="num">{f.deals}</td><td><span className={`st ${f.status}`}>{f.status}</span></td><td>{name(f.filed_by)}</td><td className="num money">{usd(f.amount_usd)}</td></tr>
            )) : <tr><td colSpan={5} style={{ color: 'var(--mute)' }}>No commission filed for {period}.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="tnote">{SWITCHES.wheel && <>Cash won on the wheel is paid with this month&rsquo;s wages. Break minutes won are spent automatically on the next shift you work, coming off the unpaid break so the time is paid. </>}Basic pay is reduced for scheduled hours not worked, measured against a full day of {dur(expectedDayMin(ctx, pid))} - the shift less its breaks. Approved paid leave is covered and costs nothing; unpaid leave is not. Overtime is paid separately and never cancels out a shortfall on another day. Only approved commission counts towards what you are owed. Overtime is valued from the basic pay at the rates the law sets - 125% on a normal day, 150% on the weekly holiday or a public holiday (Art. 59) - using an hourly rate of basic &divide; {OT_DIVISOR} (30 days &times; 8 hours). These are gross figures: tax and social security are not applied.</p>
    </div>
  )
}
