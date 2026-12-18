// ESMNT OS · built on Quasar by Haze
import { useState } from 'react'
import { useMe } from '../../lib/auth'
import { useFlags, usePlans, useProductAdmin } from '../../data/products'
import { ROLLOUT_NAMES, type Flag, type Rollout } from '../../domain/products'
import { whenText } from '../../domain/dates'
import { ask } from '../../components/Ask'
import { toast } from '../../components/Toast'
import { Empty, PHead, Pill, ProductPick, ProductTag, useNames } from './parts'

/* Products › Feature flags. Turn a feature on for everyone, for some plans or for named
   customers, per product. Products read their flags from here through the connector. */
export function Flags({ productId, embedded }: { productId?: string; embedded?: boolean }) {
  const me = useMe()
  const names = useNames()
  const flags = useFlags().data ?? []
  const plans = usePlans(me.can.billing).data ?? []
  const admin = useProductAdmin()
  const [pick, setPick] = useState('')
  const pid = productId ?? pick
  const list = flags.filter(f => !pid || f.product_id === pid)
  const edit = me.can.productAdmin
  const oops = (e: unknown) => toast((e as Error).message)

  async function addFlag() {
    const v = await ask({
      title: 'Add a feature flag', ok: 'Add',
      fields: [
        { name: 'product_id', label: 'Product', type: 'select', value: pid, options: names.products.map(p => ({ value: p.id, label: p.name })) },
        { name: 'key', label: 'Key', placeholder: 'new_dashboard', required: true },
        { name: 'description', label: 'What it switches', type: 'textarea' },
      ],
      validate: v => (/^[a-z0-9_.-]+$/.test(v.key) ? '' : 'Use small letters, digits, dots, dashes and underscores only.'),
    })
    if (!v) return
    await admin.add<Flag>('feature_flags', { ...v, rollout: 'off', plan_ids: [], customer_ids: [], updated_by: me.person?.id ?? null, updated_at: new Date().toISOString() })
      .then(() => toast('Flag added, switched off')).catch(oops)
  }
  async function setRollout(f: Flag, rollout: Rollout) {
    let patch: Partial<Flag> = { rollout }
    if (rollout === 'plans') {
      const opts = plans.filter(p => p.product_id === f.product_id)
      const v = await ask({ title: `Which plans get ${f.key}?`, ok: 'Save', fields: opts.map(p => ({ name: p.id, label: p.name, type: 'select' as const, value: f.plan_ids.includes(p.id) ? 'y' : 'n', options: [{ value: 'y', label: 'On' }, { value: 'n', label: 'Off' }] })) })
      if (!v) return
      patch = { rollout, plan_ids: Object.entries(v).filter(([, x]) => x === 'y').map(([k]) => k) }
    }
    if (rollout === 'customers') {
      const v = await ask({ title: `Which customers get ${f.key}?`, ok: 'Save', fields: names.customers.map(c => ({ name: c.id, label: c.name, type: 'select' as const, value: f.customer_ids.includes(c.id) ? 'y' : 'n', options: [{ value: 'y', label: 'On' }, { value: 'n', label: 'Off' }] })) })
      if (!v) return
      patch = { rollout, customer_ids: Object.entries(v).filter(([, x]) => x === 'y').map(([k]) => k) }
    }
    await admin.change<Flag>('feature_flags', f.id, { ...patch, updated_by: me.person?.id ?? null, updated_at: new Date().toISOString() }).catch(oops)
  }

  return (
    <div className={embedded ? '' : 'page wide'}>
      <PHead title="Feature flags" count={list.length} sub="Switch features on per product, plan or customer." embedded={embedded}>
        {!productId && <ProductPick value={pick} onChange={setPick} />}
        {edit && <button className="btn" onClick={addFlag}>Add flag</button>}
      </PHead>
      {list.length ? (
        <div className="crmtable">
          <table>
            <thead><tr><th>Flag</th>{!pid && <th>Product</th>}<th>On for</th><th>Last changed</th></tr></thead>
            <tbody>
              {list.map(f => (
                <tr key={f.id} className="static">
                  <td><b className="pmono">{f.key}</b><span className="sub">{f.description || '–'}</span></td>
                  {!pid && <td><ProductTag p={names.product(f.product_id)} /></td>}
                  <td>
                    {edit ? (
                      <select className="input" value={f.rollout} onChange={e => setRollout(f, e.target.value as Rollout)} aria-label={`Rollout of ${f.key}`}>
                        {(Object.keys(ROLLOUT_NAMES) as Rollout[]).map(r => <option key={r} value={r}>{ROLLOUT_NAMES[r]}</option>)}
                      </select>
                    ) : <Pill tone={f.rollout === 'off' ? '' : 'good'}>{ROLLOUT_NAMES[f.rollout]}</Pill>}
                    {f.rollout === 'plans' && <span className="sub">{f.plan_ids.map(id => plans.find(p => p.id === id)?.name ?? id).join(', ') || 'no plans picked'}</span>}
                    {f.rollout === 'customers' && <span className="sub">{f.customer_ids.map(id => names.customer(id)).join(', ') || 'no customers picked'}</span>}
                  </td>
                  <td>{whenText(f.updated_at)}<span className="sub">{names.person(f.updated_by)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty>No feature flags{pid ? ' for this product' : ''} yet.</Empty>}
    </div>
  )
}
