// Quasar · designed and built by Haze
import { useMe } from '../../lib/auth'
import { useTimeCtx } from '../../data/time'
import { COMM_CAP, COMM_DOCK_EACH, CUR, CUR_COMM, DEAL_TIERS } from '../../domain/constants'
import { pct, usd } from '../../domain/money'
import { commissionFor, tierLabel } from '../../domain/sales'
import '../../styles/ops.css'
import '../../styles/books.css'

/* Books › Docs: how commission works — what it is, the bands, the cap, who files and who
   signs off. Generated from the same constants the engine uses, so it cannot drift. */
export function Docs() {
  const me = useMe()
  const fx = useTimeCtx().ctx?.settings.fx_jod_per_usd ?? 0.709
  const manager = me.everyone.find(p => p.id === me.person?.manager_id)
  return (
    <div className="page">
      <div className="page-head"><div><h1>How pay is worked out</h1><p>Generated from the rules the app runs on.</p></div></div>
      <div className="docs card">
        <h3>What commission is</h3>
        <p>Earned on cleared deals. Whoever holds the payroll right enters the number of deals a rep cleared in the month; the rate and the total follow from the table below. It sits on top of basic pay and is paid only once approved. Until then it counts for nothing.</p>
        <h3>Rate per cleared deal</h3>
        <p>The band a rep lands in sets the rate for <b>every deal that month</b>, not just the ones above the threshold. Crossing into a band lifts the whole month.</p>
        <div className="tscroll"><table className="tsheet">
          <thead><tr><th>Deals in the month</th><th className="num">Per deal</th><th className="num">Total at the threshold</th></tr></thead>
          <tbody>{DEAL_TIERS.map(t => <tr key={t.from}><td>{tierLabel(t)}</td><td className="num money">{usd(t.rate)}</td><td className="num money">{t.from === 1 ? '—' : usd(commissionFor(t.from))}</td></tr>)}</tbody>
        </table></div>
        <p className="sub">So 9 deals pay {usd(commissionFor(9))}, but a tenth lifts the rate on all ten to {usd(DEAL_TIERS[1].rate)} and the month to {usd(commissionFor(10))} - the last deal is worth {usd(commissionFor(10) - commissionFor(9))} on its own. The jumps at 20, 30, 40 and 50 work the same way.</p>
        <h3>Currency</h3>
        <p>Commission is paid in <b>{CUR_COMM}</b>. Basic pay, overtime and deductions are in <b>{CUR}</b>. The two are shown apart rather than blended, and where a single all-in figure is given it says the rate it used: currently <b>{fx} {CUR}</b> to the dollar, editable in Admin › Shift.</p>
        <h3>The conduct deduction</h3>
        <p>On a clean record nothing comes off: the deal table is what bounds commission, so a rep who clears fifty deals earns {usd(commissionFor(50))} and that is what is paid.</p>
        <span className="formula cap">each live written warning &nbsp;→&nbsp; {pct(COMM_DOCK_EACH)} off the commission, total deduction capped at {pct(COMM_CAP)}</span>
        <p>It is the <b>deduction</b> that is capped, not the earnings. One live warning takes {pct(COMM_DOCK_EACH)}, two take {pct(COMM_DOCK_EACH * 2)}, and the total stops at {pct(COMM_CAP)} however bad the record - so at least {pct(1 - COMM_CAP)} of what was earned is always paid. On {usd(commissionFor(50))} the worst case still pays {usd(commissionFor(50) * (1 - COMM_CAP))}.</p>
        <p>The filing goes in whole. Payroll files what was actually cleared, the filer is told what the deduction will cost, and it is applied to what is owed. Warnings age out after twelve months, and the deduction goes with them.</p>
        <p><b>Conduct reaches commission and nothing else.</b> Basic pay, overtime, deductions and leave are untouched by a warning or a suspension - suspended days simply come off the roster. The commission deduction is the whole of the pay effect.</p>
        <p className="sub">Only <b>written</b> warnings dock commission. A documented verbal warning is a record of the conversation and carries no pay effect at all. Warnings and suspensions are recorded under HR › Conduct.</p>
        <h3>Filing and approval</h3>
        <ol>
          <li>Someone holding the <b>payroll right</b> files it. That right is granted per person in HR and is separate from managing a team, so the COO can file without anyone reporting to them.</li>
          <li>It goes to <b>that filer&rsquo;s own manager</b> to approve or reject.</li>
          <li>Approved, it counts towards what the person is owed and they are told. Rejected, it counts for nothing. A filing still pending can be withdrawn by whoever filed it.</li>
        </ol>
        <p>Anyone at the top of the chart has nobody above them, so what they file is approved as it is filed. Nobody approves their own filing.</p>
        {me.person && <p className="sub">You are signed in as <b>{me.person.name}</b>. {me.can.filePay ? <>You can file commission{manager ? <>, and it goes to <b>{manager.name}</b> to approve.</> : ', and it is approved as you file it.'}</> : 'You do not hold the payroll right, so you see only your own commission.'}</p>}
        <h3>How it reaches the paycheck</h3>
        <span className="formula">basic pay &nbsp;−&nbsp; deductions &nbsp;+&nbsp; overtime &nbsp;<span className="sub">({CUR})</span> &nbsp;&nbsp;then&nbsp;&nbsp; approved commission &nbsp;<span className="sub">({CUR_COMM})</span></span>
        <p className="sub">Commission is the middle term. Basic pay, the deductions that attach to it and overtime are payroll matters and are handled under Books › Payroll. All figures are gross: tax and social security are not applied.</p>
        <h3>What is not here yet</h3>
        <ul>
          <li>Clawback where a cleared deal is later reversed.</li>
          <li>Split or shared deals between two reps.</li>
        </ul>
      </div>
    </div>
  )
}
