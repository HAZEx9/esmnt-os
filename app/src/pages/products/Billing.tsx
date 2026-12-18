// ESMNT OS · built on Quasar by Haze
import { useState } from 'react'
import { Navigate } from 'react-router'
import { useMe } from '../../lib/auth'
import { usePlans, useProductAdmin, useSubscriptions } from '../../data/products'
import { SUB_NAMES, daysUntil, dueSoon, mrr, planMonthly, usd0, type Plan, type SubStatus, type Subscription } from '../../domain/products'
import { todayYmd } from '../../domain/dates'
import { ask } from '../../components/Ask'
import { toast } from '../../components/Toast'
import { Empty, Kpi, PHead, Pill, ProductPick, ProductTag, dateText, useNames } from './parts'

const subTone = (s: SubStatus) => (s === 'active' ? 'good' : s === 'past_due' ? 'bad' : s === 'trial' ? 'info' : s === 'paused' ? 'warn' : '')

/* Products › Billing. Plans and prices per product, every subscription, MRR by product and what
   renews soon. Money, so only logins with Handle billing (owners by default) see it. */
export function Billing({ productId, embedded }: { productId?: string; embedded?: boolean }) {
  const me = useMe()
  const names = useNames()
  const plans = usePlans(me.can.billing).data ?? []
  const all = useSubscriptions(me.can.billing).data ?? []
  const admin = useProductAdmin()
  const [pick, setPick] = useState('')
  const [status, setStatus] = useState<'' | SubStatus>('')
  const today = todayYmd()
  if (!me.can.billing) return embedded ? <Empty>Billing needs the Handle billing power.</Empty> : <Navigate to="/products/portfolio" replace />

  const pid = productId ?? pick
  const subs = all.filter(s => !pid || s.product_id === pid)
  const shown = subs.filter(s => !status || s.status === status)
  const soon = dueSoon(subs, today)
  const total = mrr(subs)
  const byProduct = names.products.map(p => ({ p, v: mrr(all.filter(s => s.product_id === p.id)) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v)
  const top = Math.max(1, ...byProduct.map(x => x.v))
  const oops = (e: unknown) => toast((e as Error).message)

  async function addSub() {
    const v = await ask({
      title: 'Add a subscription', ok: 'Add',
      fields: [
        { name: 'customer_id', label: 'Customer', type: 'select', required: true, options: names.customers.map(c => ({ value: c.id, label: c.name })) },
        { name: 'plan_id', label: 'Plan', type: 'select', required: true, options: plans.filter(p => p.active && (!pid || p.product_id === pid)).map(p => ({ value: p.id, label: `${names.product(p.product_id)?.name} · ${p.name} (${usd0(p.price_usd)}/${p.billing})` })) },
        { name: 'seats', label: 'Seats', type: 'number', value: '1', min: '1', pair: true },
        { name: 'status', label: 'Status', type: 'select', pair: true, options: (['active', 'trial'] as const).map(s => ({ value: s, label: SUB_NAMES[s] })) },
        { name: 'renews_on', label: 'Renews or trial ends', type: 'date' },
      ],
    })
    if (!v) return
    const plan = plans.find(p => p.id === v.plan_id)!
    const seats = Math.max(1, Number(v.seats) || 1)
    await admin.add<Subscription>('subscriptions', {
      customer_id: v.customer_id, product_id: plan.product_id, plan_id: plan.id, seats, status: v.status as SubStatus,
      mrr_usd: planMonthly(plan, seats), started_on: today,
      renews_on: v.status === 'trial' ? null : v.renews_on || null, trial_ends: v.status === 'trial' ? v.renews_on || null : null,
    }).then(() => toast('Subscription added')).catch(oops)
  }
  async function addPlan() {
    const v = await ask({
      title: 'Add a plan', ok: 'Add',
      fields: [
        { name: 'product_id', label: 'Product', type: 'select', value: pid, options: names.products.map(p => ({ value: p.id, label: p.name })) },
        { name: 'name', label: 'Plan name', required: true },
        { name: 'price_usd', label: 'Price (USD)', type: 'number', min: '0', step: '0.01', required: true, pair: true },
        { name: 'billing', label: 'Billed', type: 'select', pair: true, options: [{ value: 'month', label: 'Monthly' }, { value: 'year', label: 'Yearly' }, { value: 'once', label: 'Once' }, { value: 'custom', label: 'Custom' }] },
        { name: 'features', label: 'Features, one per line', type: 'textarea' },
      ],
    })
    if (!v) return
    const id = `${v.product_id}-${v.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
    await admin.add<Plan>('plans', { id, product_id: v.product_id, name: v.name, price_usd: Number(v.price_usd), billing: v.billing as Plan['billing'], features: v.features.split('\n').map(s => s.trim()).filter(Boolean), active: true, sort: plans.length })
      .then(() => toast('Plan added')).catch(oops)
  }
  const setStatusOf = (s: Subscription, st: SubStatus) => admin.change<Subscription>('subscriptions', s.id, { status: st, cancelled_on: st === 'cancelled' ? today : null }).catch(oops)

  return (
    <div className={embedded ? '' : 'page wide'}>
      <PHead title="Billing" count={subs.length} sub="Plans, subscriptions and recurring revenue." embedded={embedded}>
        {!productId && <ProductPick value={pick} onChange={setPick} />}
        <button className="btn ghost" onClick={addPlan}>Add plan</button>
        <button className="btn" onClick={addSub}>Add subscription</button>
      </PHead>
      <div className="pkpis">
        <Kpi label="MRR" value={usd0(total)} sub={`${usd0(total * 12)} ARR`} />
        <Kpi label="Active" value={String(subs.filter(s => s.status === 'active').length)} />
        <Kpi label="On trial" value={String(subs.filter(s => s.status === 'trial').length)} />
        <Kpi label="Past due" value={String(subs.filter(s => s.status === 'past_due').length)} tone={subs.some(s => s.status === 'past_due') ? 'bad' : 'good'} sub={usd0(subs.filter(s => s.status === 'past_due').reduce((t, s) => t + Number(s.mrr_usd), 0)) + ' a month at risk'} />
        <Kpi label="Renewing in 30 days" value={String(soon.length)} />
      </div>
      <div className="pcols">
        <div>
          <div className="crmbar">
            <div className="crmseg" role="group" aria-label="Status">
              {(['', 'active', 'trial', 'past_due', 'paused', 'cancelled'] as const).map(s => <button key={s} className={status === s ? 'on' : ''} onClick={() => setStatus(s)}>{s ? SUB_NAMES[s] : 'All'}</button>)}
            </div>
          </div>
          {shown.length ? (
            <div className="crmtable">
              <table>
                <thead><tr><th>Customer</th>{!pid && <th>Product</th>}<th>Plan</th><th>Status</th><th>Renews</th><th className="num">MRR</th><th /></tr></thead>
                <tbody>
                  {shown.map(s => {
                    const due = s.status === 'trial' ? s.trial_ends : s.renews_on
                    const d = daysUntil(due, today)
                    return (
                      <tr key={s.id} className="static">
                        <td><b>{names.customer(s.customer_id)}</b><span className="sub">{s.seats} seat{s.seats === 1 ? '' : 's'} · since {dateText(s.started_on)}</span></td>
                        {!pid && <td><ProductTag p={names.product(s.product_id)} /></td>}
                        <td>{plans.find(p => p.id === s.plan_id)?.name ?? 'Custom'}</td>
                        <td><Pill tone={subTone(s.status)}>{SUB_NAMES[s.status]}</Pill></td>
                        <td>{due ? <>{dateText(due)}{d !== null && d >= 0 && d <= 30 && <span className="sub">in {d} day{d === 1 ? '' : 's'}</span>}</> : '–'}</td>
                        <td className="num">{usd0(s.mrr_usd)}</td>
                        <td><select className="input" aria-label="Change status" value={s.status} onChange={e => setStatusOf(s, e.target.value as SubStatus)}>
                          {(['trial', 'active', 'past_due', 'paused', 'cancelled'] as const).map(x => <option key={x} value={x}>{SUB_NAMES[x]}</option>)}
                        </select></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : <Empty>No subscriptions{status ? ' with that status' : ''}.</Empty>}
        </div>
        <div>
          {!pid && byProduct.length > 0 && (
            <section className="psect">
              <h2>MRR by product</h2>
              <div className="prbars">
                {byProduct.map(({ p, v }) => (
                  <div key={p.id} className="prbar"><ProductTag p={p} /><span className="track"><i style={{ width: `${(v / top) * 100}%`, background: p.colour }} /></span><b>{usd0(v)}</b></div>
                ))}
              </div>
            </section>
          )}
          <section className="psect">
            <h2>Due in the next 30 days</h2>
            {soon.length ? soon.map(s => (
              <div key={s.id} style={{ display: 'flex', gap: 8, padding: '6px 0', borderTop: '1px solid var(--line)', fontSize: 'var(--fs-sm)' }}>
                <span style={{ flex: 1 }}>{names.customer(s.customer_id)}<span className="sub muted" style={{ display: 'block', fontSize: 'var(--fs-xs)' }}>{names.product(s.product_id)?.name} · {s.status === 'trial' ? 'trial ends' : 'renews'} {dateText(s.status === 'trial' ? s.trial_ends : s.renews_on)}</span></span>
                <b>{usd0(s.mrr_usd)}</b>
              </div>
            )) : <p className="muted" style={{ margin: 0 }}>Nothing due.</p>}
          </section>
          <section className="psect">
            <h2>Plans</h2>
            <div className="pplans">
              {plans.filter(p => !pid || p.product_id === pid).map(p => (
                <div key={p.id} className={`pplan${p.active ? '' : ' off'}`}>
                  {!pid && <ProductTag p={names.product(p.product_id)} small />}
                  <b>{p.name}</b>
                  <div className="price">{p.billing === 'custom' ? 'Custom' : usd0(p.price_usd)} <small>{p.billing === 'month' ? '/month' : p.billing === 'year' ? '/year' : p.billing === 'once' ? 'once' : ''}</small></div>
                  {p.features.length > 0 && <ul>{p.features.map(f => <li key={f}>{f}</li>)}</ul>}
                  <button className="satbtn" style={{ marginTop: 8 }} onClick={() => admin.change<Plan>('plans', p.id, { active: !p.active }).catch(oops)}>{p.active ? 'retire' : 'bring back'}</button>
                </div>
              ))}
            </div>
            {!plans.some(p => !pid || p.product_id === pid) && <p className="muted" style={{ margin: 0 }}>No plans yet.</p>}
          </section>
        </div>
      </div>
    </div>
  )
}
