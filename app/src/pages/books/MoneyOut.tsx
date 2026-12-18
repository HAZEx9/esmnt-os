// Quasar · designed and built by Haze
import { useMemo, useState } from 'react'
import { useMe } from '../../lib/auth'
import { usePayAdmin } from '../../data/books'
import { CUR } from '../../domain/constants'
import { MONTHNAME, periodOf, todayYmd } from '../../domain/dates'
import { money } from '../../domain/money'
import { FIN_CATS, breakdown, lastMonths, pnl } from '../../domain/pay'
import { GroupedBars } from '../../components/GroupedBars'
import { toast } from '../../components/Toast'
import { LineForm, useBookFigures } from './Pnl'
import '../../styles/ops.css'
import '../../styles/books.css'
import { PageSkeleton } from '../../components/Skeleton'

const VIZ = { s1: '#2a78d6', s2: '#eb6834' }

/* Books › Money out: every cost the business carries. Wages come from the pay engine;
   everything else is recorded here and feeds the P&L. */
export function MoneyOut() {
  const me = useMe()
  const admin = usePayAdmin()
  const [period, setPeriod] = useState(periodOf(todayYmd()))
  const [cat, setCat] = useState('All')
  const [adding, setAdding] = useState(false)
  const months = useMemo(() => [...new Set([...lastMonths(6), period])].sort(), [period])
  const f = useBookFigures(months)
  if (!me.can.books) return <div className="page"><div className="card muted">The company books are for owners and whoever keeps the books.</div></div>
  if (!f) return <PageSkeleton />

  const p = pnl(f.lines, period, f.wages[period] ?? 0)
  const rows = p.rows.filter(l => l.kind === 'expense' && (cat === 'All' || l.category === cat)).sort((a, b) => b.day.localeCompare(a.day))
  const manual = rows.reduce((a, l) => a + l.amount_jod, 0)
  const byCat = breakdown(f.lines, period, 'expense', p.wages)
  const chartMonths = lastMonths(6)

  return (
    <div className="page wide">
      <div className="tbar">
        <div className="tdayhead"><b>Money out</b><small>Every cost the business carries.</small></div>
        <label className="tpick"><span>Month</span><input type="month" value={period} onChange={e => e.target.value && setPeriod(e.target.value)} /></label>
        <label className="tpick"><span>Category</span><select value={cat} onChange={e => setCat(e.target.value)}>{['All', ...FIN_CATS.expense].map(c => <option key={c} value={c}>{c}</option>)}</select></label>
        <button className="btn" onClick={() => setAdding(a => !a)}>Record a cost</button>
        <div className="tchips">
          <span className="chip bad">Out this month <b>{money(p.out)}</b></span>
          <span className="chip">Wages <b>{money(p.wages)}</b></span>
          <span className="chip">Everything else <b>{money(p.manual)}</b></span>
        </div>
      </div>
      {adding && <LineForm kind="expense" onDone={d => { setAdding(false); if (d) setPeriod(periodOf(d)) }} />}
      <div className="charts">
        <GroupedBars title="Where the money goes" sub={`Six months, in ${CUR}.`} labels={chartMonths.map(m => MONTHNAME[+m.split('-')[1] - 1].slice(0, 3))}
          series={[{ name: 'Wages', colour: VIZ.s2, values: chartMonths.map(m => f.wages[m] ?? 0) }, { name: 'Everything else', colour: VIZ.s1, values: chartMonths.map(m => pnl(f.lines, m, 0).manual) }]} />
      </div>
      <div className="tscroll">
        <table className="tsheet">
          <thead><tr><th>Date</th><th>Category</th><th>Paid to</th><th>What for</th><th className="num">Amount</th><th></th></tr></thead>
          <tbody>
            {(cat === 'All') && <tr className="auto"><td>{period}-01</td><td>Wages</td><td>The floor</td><td>Everything owed to staff this month</td><td className="num money">{money(p.wages)}</td><td /></tr>}
            {rows.length ? rows.map(l => (
              <tr key={l.id}><td>{l.day}</td><td>{l.category}</td><td>{l.vendor || '-'}</td><td>{l.note}</td><td className="num money">{money(l.amount_jod)}</td>
                <td><button className="satbtn" onClick={() => admin.removeLine(l.id).catch(e => toast(e.message))}>remove</button></td></tr>
            )) : <tr><td colSpan={6} style={{ color: 'var(--mute)' }}>Nothing recorded for {period}{cat === 'All' ? '' : ` under ${cat}`}.</td></tr>}
          </tbody>
          <tfoot><tr><td colSpan={4}>{Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]).map(k => `${k} ${money(byCat[k])}`).join(' · ')}</td><td className="num money">{money(cat === 'All' ? p.out : manual)}</td><td /></tr></tfoot>
        </table>
      </div>
      <p className="tnote">Every cost the business carries. The <b>Wages</b> line comes from the pay engine and updates itself; everything else is recorded here and feeds straight into the P&amp;L.</p>
    </div>
  )
}
