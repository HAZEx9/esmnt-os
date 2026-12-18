// ESMNT OS · built on Quasar by Haze
import { useState } from 'react'
import { Navigate } from 'react-router'
import { useMe } from '../../lib/auth'
import { useAudit } from '../../data/products'
import { auditSentence } from '../../domain/products'
import { whenText } from '../../domain/dates'
import { Empty, PHead, ProductPick, ProductTag, useNames } from './parts'

/* Products › Audit log. Every change anyone made to a product, a customer's billing, a flag or a
   product user, written by the database itself (and by the connector for changes made inside a
   product). Nobody can edit or delete it. */
export function Audit({ productId, embedded }: { productId?: string; embedded?: boolean }) {
  const me = useMe()
  const names = useNames()
  const allowed = me.can.productAdmin || me.can.billing
  const all = useAudit(allowed).data ?? []
  const [pick, setPick] = useState('')
  const [who, setWho] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  if (!allowed) return embedded ? <Empty>The audit log needs Run products or Handle billing.</Empty> : <Navigate to="/products/portfolio" replace />
  const pid = productId ?? pick
  const list = all.filter(a => (!pid || a.product_id === pid) && (!who || a.actor_id === who))
  const actors = [...new Set(all.map(a => a.actor_id).filter(Boolean))] as string[]

  return (
    <div className={embedded ? '' : 'page wide'}>
      <PHead title="Audit log" count={list.length} sub="Every change to products, billing, flags and product users. Nobody can edit it." embedded={embedded}>
        {!productId && <ProductPick value={pick} onChange={setPick} />}
        <select className="input" value={who} onChange={e => setWho(e.target.value)} aria-label="Who">
          <option value="">Everyone</option>{actors.map(a => <option key={a} value={a}>{names.person(a)}</option>)}
        </select>
      </PHead>
      {list.length ? (
        <div className="crmtable">
          <table>
            <thead><tr><th>When</th><th>Who</th><th>What</th>{!pid && <th>Product</th>}<th>Detail</th></tr></thead>
            <tbody>
              {list.slice(0, 400).map(a => (
                <tr key={a.id} onClick={() => setOpen(open === a.id ? null : a.id)}>
                  <td>{whenText(a.at)}<span className="sub">{new Date(a.at).toLocaleString('en-GB')}</span></td>
                  <td>{a.actor_id ? names.person(a.actor_id) : 'System'}</td>
                  <td><b>{auditSentence(a.action)}</b><span className="sub">{a.target}</span></td>
                  {!pid && <td><ProductTag p={names.product(a.product_id)} small /></td>}
                  <td style={{ whiteSpace: 'normal', maxWidth: 420 }}>{open === a.id
                    ? <pre className="pmono" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{JSON.stringify(a.detail, null, 2)}</pre>
                    : <span className="muted">Show</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty>Nothing recorded yet.</Empty>}
    </div>
  )
}
