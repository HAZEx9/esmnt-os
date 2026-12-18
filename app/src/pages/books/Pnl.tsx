// Quasar · designed and built by Haze
import { useMemo, useState, type FormEvent } from 'react'
import { SWITCHES } from '../../domain/switches'
import { useMe } from '../../lib/auth'
import { useBooks, useFloorCtx, usePayAdmin, usePayData } from '../../data/books'
import { CUR } from '../../domain/constants'
import { MONTHNAME, daysInMonth, pad2, periodOf, todayYmd } from '../../domain/dates'
import { money } from '../../domain/money'
import { FIN_CATS, OWNERS, RETAIN_PCT, breakdown, declared, distributableFrom, lastMonths, payrollCost, pnl, retainedFrom, type FinLine } from '../../domain/pay'
import { GroupedBars } from '../../components/GroupedBars'
import { ask } from '../../components/Ask'
import { toast } from '../../components/Toast'
import '../../styles/ops.css'
import '../../styles/books.css'
import { PageSkeleton } from '../../components/Skeleton'
import { CountUp } from '../../components/CountUp'

const VIZ = { s1: '#2a78d6', s2: '#eb6834', s3: '#1baf7a' }
const monthLabel = (p: string) => MONTHNAME[+p.split('-')[1] - 1].slice(0, 3)
const endOf = (p: string) => { const [y, m] = p.split('-').map(Number); return `${p}-${pad2(daysInMonth(y, m - 1))}` }

/** wages for every month the books need, from the pay engine, plus the lines and the bank */
export function useBookFigures(months: string[]) {
  const me = useMe()
  const ctx = useFloorCtx(`${months[0]}-01`, endOf(months[months.length - 1]), me.can.full)
  const pay = usePayData()
  const books = useBooks(me.can.books)
  return useMemo(() => {
    if (!ctx || !pay || !books.data) return null
    const wages: Record<string, number> = {}
    for (const m of months) wages[m] = payrollCost(ctx, pay, m)
    return { ...books.data, wages, fx: pay.fx }
  }, [ctx, pay, books.data, months])
}

/* Books › P&L: the company books, kept by whoever runs the floor. Lines are entered by hand,
   except wages, which come from what everyone is actually owed. */
export function Pnl() {
  const me = useMe()
  const admin = usePayAdmin()
  const [period, setPeriod] = useState(periodOf(todayYmd()))
  const [adding, setAdding] = useState(false)
  /* this month and the six before it, plus every month on the books, so the bank adds up */
  const months = useMemo(() => [...new Set([...lastMonths(6), period])].sort(), [period])
  const f = useBookFigures(months)
  if (!me.can.books) return <div className="page"><div className="card muted">The company books are for owners and whoever keeps the books.</div></div>
  if (!f) return <PageSkeleton />

  const p = pnl(f.lines, period, f.wages[period] ?? 0)
  const up = p.net >= 0
  /* the bank: every month's retention in, withdrawals out */
  const bankIn = months.reduce((a, m) => a + retainedFrom(pnl(f.lines, m, f.wages[m] ?? 0).net), 0)
  const bankOut = f.bank.reduce((a, w) => a + w.amount_jod, 0)
  const balance = bankIn - bankOut
  const chartMonths = lastMonths(6)
  const per = chartMonths.map(m => pnl(f.lines, m, f.wages[m] ?? 0))

  const bars = (kind: 'income' | 'expense') => {
    const b = breakdown(f.lines, period, kind, p.wages), keys = Object.keys(b).sort((x, y) => b[y] - b[x]), max = keys.length ? b[keys[0]] : 0
    if (!keys.length || !max) return <small>Nothing recorded.</small>
    return <div className="pnlbars">{keys.slice(0, 5).map(k => (
      <div key={k} className="pnlbar"><span>{k}</span><i style={{ width: `${Math.max(3, Math.round((b[k] / max) * 100))}%`, background: kind === 'income' ? 'var(--ok)' : 'var(--bad)' }} /><b>{money(b[k])}</b></div>
    ))}</div>
  }

  async function withdraw() {
    const v = await ask({
      title: 'Take money out of the bank', intro: `Balance: ${money(balance)}`, ok: 'Withdraw',
      fields: [{ name: 'amount', label: 'How much is coming out? (JOD)', type: 'number', min: '0', step: '0.01', required: true }, { name: 'note', label: 'What is it for?' }],
      validate: v => !(+v.amount > 0) ? 'That is not an amount.' : +v.amount > balance + 0.005 ? `There is only ${money(balance)} in the bank.` : '',
    })
    if (v) admin.withdrawBank({ day: todayYmd(), amount_jod: Math.round(+v.amount * 100) / 100, note: v.note, created_by: me.person!.id }).catch(e => toast(e.message))
  }

  const ret = retainedFrom(p.net), pot = distributableFrom(p.net), dec = declared(f.divs, period, p.net), held = pot - dec

  return (
    <div className="page wide">
      <div className="tbar">
        <div className="tdayhead"><b>Profit and loss</b><small>The company books. Wages come from Books › What you are owed.</small></div>
        <label className="tpick"><span>Month</span><input type="month" value={period} onChange={e => e.target.value && setPeriod(e.target.value)} /></label>
        <button className="btn" onClick={() => setAdding(a => !a)}>Add a line</button>
        <div className="tchips">
          <span className="chip good">In <b>{money(p.income)}</b></span>
          <span className="chip bad">Out <b>{money(p.out)}</b></span>
          <span className={`chip${up ? ' good' : ' bad'}`}>Net <b>{money(p.net)}</b></span>
        </div>
      </div>
      {adding && <LineForm onDone={d => { setAdding(false); if (d) setPeriod(periodOf(d)) }} />}

      <div className="pnl">
        <div className="pnlcard in"><b>Money in</b><div className="v"><CountUp value={p.income} format={money} /></div>{bars('income')}</div>
        <div className="pnlcard out"><b>Money out</b><div className="v"><CountUp value={p.out} format={money} /></div>{bars('expense')}</div>
        <div className={`pnlcard net ${up ? 'up' : 'down'}`}><b>{up ? 'Profit' : 'Loss'}</b><div className="v"><CountUp value={Math.abs(p.net)} format={money} /></div>
          <small>{period}. {p.income ? `${Math.round((p.net / p.income) * 100)}% margin on ${money(p.income)} in.` : 'No income recorded yet.'}</small></div>
      </div>

      <div className="charts">
        <GroupedBars title="Revenue, cost and profit" sub={`Six months, in ${CUR}. Cost includes wages.`} labels={chartMonths.map(monthLabel)}
          series={[{ name: 'Revenue', colour: VIZ.s1, values: per.map(q => q.income) }, { name: 'Cost', colour: VIZ.s2, values: per.map(q => q.out) }, { name: 'Profit', colour: VIZ.s3, values: per.map(q => Math.max(0, q.net)) }]} />
        <GroupedBars title="Dividends declared" sub="What was actually distributed each month, by owner." labels={chartMonths.map(monthLabel)}
          series={OWNERS.map(o => ({ name: o.name, colour: o.c, values: chartMonths.map((m, i) => (per[i].net > 0 ? (declared(f.divs, m, per[i].net) * o.pct) / 100 : 0)) }))} />
      </div>

      <div className="divwrap">
        {p.net <= 0 ? <>
          <div className="divhead"><b>Dividends</b><small>{OWNERS.map(o => `${o.name} ${o.pct}%`).join(' · ')}</small></div>
          <p className="divnone">{period} did not turn a profit, so nothing goes to the bank and there is nothing to distribute.</p>
        </> : <>
          <div className="divhead"><b>Dividends for {period}</b><small>{OWNERS.map(o => `${o.name} ${o.pct}%`).join(' · ')}</small>
            <label className="declare">Distribute
              <input type="number" min={0} step={1} key={`${period}-${dec}`} defaultValue={Math.round(dec * 100) / 100}
                onBlur={e => { let v = Math.max(0, +e.target.value || 0); if (v > pot) v = pot; if (Math.abs(v - dec) > 0.005) admin.declare(period, v).catch(err => toast(err.message)) }} />
            </label></div>
          <div className="divsplit">
            <div className="divstep"><span>Profit</span><b>{money(p.net)}</b></div>
            <div className="divstep bank"><span>{RETAIN_PCT}% to the business bank</span><b>− {money(ret)}</b></div>
            <div className="divstep pot"><span>Left to share</span><b>{money(pot)}</b></div>
          </div>
          <div className="divrows">{OWNERS.map(o => <div key={o.name} className="divrow" style={{ ['--dc' as string]: o.c }}><b>{o.name}</b><span className="pct">{o.pct}% of the company</span><div className="amt">{money((dec * o.pct) / 100)}</div></div>)}</div>
          {held > 0.005 && <p className="divnote">{money(held)} of the share pot is being left undeclared this month.</p>}
        </>}
        <div className="bankbar">
          <div className="bankbal"><span>Business bank</span><b>{money(balance)}</b><small>{money(bankIn)} put in, {money(bankOut)} taken out</small></div>
          <button className="btn ghost mini" onClick={withdraw}>Record a withdrawal</button>
          {f.bank.length > 0 && <div className="banklist">{f.bank.slice(0, 4).map(w => <span key={w.id} className="bankrow">{w.day} · {money(w.amount_jod)}{w.note ? ` · ${w.note}` : ''}<button className="satbtn" onClick={() => admin.undoBank(w.id).catch(e => toast(e.message))}>undo</button></span>)}</div>}
        </div>
      </div>

      <div className="tscroll">
        <table className="tsheet">
          <thead><tr><th>Date</th><th>In / out</th><th>Category</th><th>Who</th><th>What for</th><th className="num">Amount</th><th></th></tr></thead>
          <tbody>
            <tr className="auto"><td>{period}-01</td><td className="kout">out</td><td>Wages</td><td>The floor</td><td>Everything owed to staff this month, from Books › What you are owed</td><td className="num money">{money(p.wages)}</td><td /></tr>
            {[...p.rows].sort((a, b) => b.day.localeCompare(a.day)).map(l => (
              <tr key={l.id}><td>{l.day}</td><td className={l.kind === 'income' ? 'kin' : 'kout'}>{l.kind === 'income' ? 'in' : 'out'}</td><td>{l.category}</td><td>{l.vendor || '-'}</td><td>{l.note}</td><td className="num money">{money(l.amount_jod)}</td>
                <td><button className="satbtn" onClick={() => admin.removeLine(l.id).catch(e => toast(e.message))}>remove</button></td></tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={5}>{p.rows.length + 1} lines</td><td className="num money">{money(p.net)}</td><td>net</td></tr></tfoot>
        </table>
      </div>
      <p className="tnote">The <b>Wages</b> line is worked out from the pay engine - basic less deductions, plus overtime, {SWITCHES.wheel ? 'wheel winnings ' : ''}and approved commission at {f.fx} to the dollar - for everyone on the books. It updates itself; every other line is entered here. Figures are gross, before tax and social security.</p>
    </div>
  )
}

export function LineForm({ onDone, kind = 'expense' }: { onDone: (day?: string) => void; kind?: 'income' | 'expense' }) {
  const me = useMe()
  const admin = usePayAdmin()
  const [f, setF] = useState({ kind, category: FIN_CATS[kind][0] as string, day: todayYmd(), amount: '', vendor: '', note: '' })
  async function submit(e: FormEvent) {
    e.preventDefault()
    const amt = +f.amount
    if (!(amt > 0)) { toast('Put in an amount.'); return }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.day)) { toast('Pick a date.'); return }
    const row: Omit<FinLine, 'id' | 'created_at'> = { day: f.day, kind: f.kind, category: f.category, vendor: f.vendor.trim(), note: f.note.trim(), amount_jod: Math.round(amt * 100) / 100, created_by: me.person!.id }
    try { await admin.addLine(row); onDone(f.day) } catch (err) { toast((err as Error).message) }
  }
  return (
    <form className="mcform" onSubmit={submit}>
      <div className="mchead"><b>Add a line</b><button className="close" type="button" aria-label="Cancel" onClick={() => onDone()}>✕</button></div>
      <div className="mcbody">
        <div className="mccol">
          <div className="mcpair">
            <label className="tpick"><span>In or out</span><select value={f.kind} onChange={e => { const k = e.target.value as 'income' | 'expense'; setF(s => ({ ...s, kind: k, category: FIN_CATS[k][0] })) }}><option value="income">Money in</option><option value="expense">Money out</option></select></label>
            <label className="tpick"><span>Category</span><select value={f.category} onChange={e => setF(s => ({ ...s, category: e.target.value }))}>{FIN_CATS[f.kind].map(c => <option key={c} value={c}>{c}</option>)}</select></label>
          </div>
          <div className="mcpair">
            <label className="tpick"><span>Amount ({CUR})</span><input autoFocus type="number" min={0} step="0.01" value={f.amount} onChange={e => setF(s => ({ ...s, amount: e.target.value }))} /></label>
            <label className="tpick"><span>Date</span><input type="date" value={f.day} onChange={e => setF(s => ({ ...s, day: e.target.value }))} /></label>
          </div>
        </div>
        <div className="mccol">
          <label className="tpick"><span>{f.kind === 'income' ? 'From' : 'Paid to'}</span><input value={f.vendor} onChange={e => setF(s => ({ ...s, vendor: e.target.value }))} placeholder="Optional" /></label>
          <label className="tpick"><span>What for</span><input value={f.note} onChange={e => setF(s => ({ ...s, note: e.target.value }))} placeholder="Optional" /></label>
        </div>
      </div>
      <div className="mcfoot"><p className="tnote" style={{ margin: 0, flex: 1 }}>Feeds straight into the P&amp;L for that month.</p><button className="btn" type="submit">Save</button></div>
    </form>
  )
}
