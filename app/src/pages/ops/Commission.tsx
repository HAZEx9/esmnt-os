// Quasar · designed and built by Haze
import { useState } from 'react'
import { SWITCHES } from '../../domain/switches'
import { useMe } from '../../lib/auth'
import { useTimeCtx } from '../../data/time'
import { useDeals, useFilings, useWarnings } from '../../data/sales'
import { CUR, CUR_COMM, DEAL_TIERS, SPIN_EVERY, SPIN_TYPES } from '../../domain/constants'
import { commDockPct, commissionFor, dealRate, dealTitle, nextTier, spinBreakdown, spinQualifying, spinsLeft, tierFor, tierLabel, towardNextSpin } from '../../domain/sales'
import { pad2, periodOf, todayYmd } from '../../domain/dates'
import { money, pct, usd } from '../../domain/money'
import { PersonPick } from '../../components/PersonPick'
import '../../styles/ops.css'
import { PageSkeleton } from '../../components/Skeleton'

/* Operations › Commission: what a rep is on course to earn, from the deals they have
   logged. An expectation, not a promise — payroll's approved filing is what is owed. */
export function Commission() {
  const me = useMe()
  const { ctx } = useTimeCtx()
  const deals = useDeals().data
  const filings = useFilings().data ?? []
  const warnings = useWarnings().data ?? []
  const [pid, setPid] = useState(me.person?.id ?? '')
  const [period, setPeriod] = useState(periodOf(todayYmd()))
  if (!ctx || !deals) return <PageSkeleton />

  const fx = +ctx.settings.fx_jod_per_usd
  const jod = (n: number) => money(n * fx, CUR)
  const mine = deals.filter(d => d.person_id === pid && periodOf(d.day) === period)
  const n = mine.length, band = tierFor(n), rate = dealRate(n), gross = commissionFor(n)
  const nx = nextTier(n), toNext = nx ? nx.from - n : 0, atNext = nx ? commissionFor(nx.from) : 0
  const dp = commDockPct(warnings, pid, ctx.now), docked = gross * dp, payable = gross - docked
  const filed = filings.find(f => f.person_id === pid && f.period === period)
  const sLeft = spinsLeft(deals, ctx.spins, pid), sNext = towardNextSpin(deals, pid)
  const q = spinQualifying(deals, pid), br = spinBreakdown(deals, pid)

  return (
    <div className="page wide">
      <div className="tbar">
        <div className="tdayhead"><b>What you are on course to earn</b><small>From the deals logged in Plus. It becomes owed once payroll files it and it is approved.</small></div>
        <PersonPick value={pid} onChange={setPid} />
        <label className="tpick"><span>Month</span><input type="month" value={period} onChange={e => e.target.value && setPeriod(e.target.value)} /></label>
        <div className="tchips">
          <span className="chip good">Closed <b>{n}</b></span>
          {SWITCHES.wheel && sLeft > 0 && <span className="chip warn">Spins <b>{sLeft}</b></span>}
          <span className="chip">Rate <b>{rate ? usd(rate) : '-'}</b></span>
          <span className="chip">Band <b>{band ? tierLabel(band) : '-'}</b></span>
          {nx && <span className="chip warn">{toNext} to {usd(nx.rate)}</span>}
        </div>
      </div>

      <div className="tbal">
        <div className="bal"><b>Expected this month</b>
          <div className="big owed money">{usd(payable)}</div>
          <small>{n} closed deal{n === 1 ? '' : 's'}{rate ? ` at ${usd(rate)} each` : ''}. <b>{jod(payable)}</b> at {fx} to the dollar.</small>
          <cite>{docked ? `${usd(gross)} earned, less ${pct(dp)} (${usd(docked)}) for conduct` : 'Not yet filed or approved'}</cite></div>
        {SWITCHES.wheel && <div className="bal"><b>Wheel spins</b>
          <div className={`big${sLeft ? ' owed' : ''}`}>{sLeft}</div>
          <small>{q ? `${Object.entries(br).map(([t, c]) => `${c} ${t}`).join(', ')} - ${q} toward spins. ` : ''}<b>{sNext.need} more</b> {SPIN_TYPES.join(' or ')} earns another.</small>
          <cite>One spin per {SPIN_EVERY} {SPIN_TYPES.join(' or ')}</cite></div>}
        {nx ? (
          <div className="bal"><b>Next band</b><div className="big money">{usd(atNext)}</div>
            <small><b>{toNext} more</b> lifts every deal this month to {usd(nx.rate)}. That is {usd(atNext - gross)} more than you are on now.</small>
            <cite>{tierLabel(nx)} band</cite></div>
        ) : (
          <div className="bal"><b>Top band</b><div className="big money">{usd(rate)}</div>
            <small>Every deal this month pays the top rate.</small><cite>{band ? tierLabel(band) : ''}</cite></div>
        )}
        <div className="bal"><b>Filed by payroll</b><div className="big money">{filed ? usd(filed.amount_usd) : '-'}</div>
          <small>{filed ? `${filed.deals} deal${filed.deals === 1 ? '' : 's'}, ${filed.status}${filed.deals !== n ? `. Your log says ${n}.` : '.'}` : `Nothing filed yet for ${period}.`}</small>
          <cite>Only approved commission is owed</cite></div>
      </div>

      <div className="tscroll">
        <table className="tsheet">
          <thead><tr><th>Deals in the month</th><th className="num">Per deal</th><th className="num">Month total</th><th className="num">In {CUR}</th><th></th></tr></thead>
          <tbody>
            {DEAL_TIERS.map(t => {
              const here = band?.from === t.from, isNext = nx?.from === t.from
              return (
                <tr key={t.from} className={here ? 'tiernow' : isNext ? 'tiernext' : ''}>
                  <td>{tierLabel(t)}</td>
                  <td className="num money">{usd(t.rate)}</td>
                  <td className="num money">{t.from === 1 ? `${usd(commissionFor(1))} - ${usd(commissionFor(9))}` : usd(commissionFor(t.from))}</td>
                  <td className="num money">{t.from === 1 ? `${jod(commissionFor(1))} - ${jod(commissionFor(9))}` : jod(commissionFor(t.from))}</td>
                  <td>{here ? <span className="tierflag">You are here</span> : isNext ? <span className="tierflag next">{toNext} more</span> : null}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot><tr><td>This month</td><td className="num money">{rate ? usd(rate) : '-'}</td><td className="num money">{usd(gross)}</td><td className="num money">{jod(gross)}</td><td>{n} closed</td></tr></tfoot>
        </table>
      </div>

      <h3 className="occh" style={{ marginTop: 20 }}>The month's deals</h3>
      <div className="tscroll">
        <table className="tsheet">
          <thead><tr><th>Submitted</th><th>Deal id</th><th>Status</th><th>Client id</th><th>Title</th><th>Type</th><th>Counts</th></tr></thead>
          <tbody>
            {mine.length ? mine.map(d => {
              const t = new Date(d.created_at)
              return (
                <tr key={d.id}>
                  <td>{d.day} {pad2(t.getHours())}:{pad2(t.getMinutes())}</td>
                  <td>{d.deal_ref}</td>
                  <td><span className="st done">closed</span></td>
                  <td>{d.client}</td>
                  <td>{dealTitle(d)}{d.fished_from && <span className="fishfrom"> fished from {me.everyone.find(p => p.id === d.fished_from)?.name}</span>}</td>
                  <td><span className={`dtype t-${d.type}`}>{d.type}</span></td>
                  <td>{SPIN_TYPES.includes(d.type) && <span className="tierflag next">toward a spin</span>}</td>
                </tr>
              )
            }) : <tr><td colSpan={7} style={{ color: 'var(--mute)' }}>No deals logged for {period}.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="tnote">The band you land in sets the rate for <b>every deal that month</b>, not just the ones above the line - so crossing into a band lifts the whole month. These figures come from what has been logged in Plus. They become owed only once payroll files them and they are approved, which is what Books shows. Every {SPIN_EVERY} {SPIN_TYPES.join(' or ')} closes earns a spin on the wheel. Commission is paid in {CUR_COMM}. The {CUR} column converts at {fx}, the rate set in Admin › Shift.</p>
    </div>
  )
}
