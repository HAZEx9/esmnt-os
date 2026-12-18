// ESMNT OS · built on Quasar by Haze
import { useState } from 'react'
import { useMe } from '../../lib/auth'
import { callConnector, useProductAdmin, useProductUsers } from '../../data/products'
import { type ProductUser } from '../../domain/products'
import { whenText } from '../../domain/dates'
import { ConfirmButton } from '../../components/ConfirmButton'
import { toast } from '../../components/Toast'
import { Empty, PHead, Pill, ProductPick, ProductTag, useNames } from './parts'

/* Products › Users. Look up anyone who uses an ESMNT product, in any product. With Run products
   you can suspend or restore them; on a product with a live connector the change is made in the
   product itself, otherwise it is kept here as the record. Every change goes to the audit log. */
export function ProductUsers({ productId, embedded }: { productId?: string; embedded?: boolean }) {
  const me = useMe()
  const names = useNames()
  const all = useProductUsers().data ?? []
  const admin = useProductAdmin()
  const [pick, setPick] = useState('')
  const [q, setQ] = useState('')
  const [st, setSt] = useState<'' | ProductUser['status']>('')
  const pid = productId ?? pick
  const list = all
    .filter(u => !pid || u.product_id === pid)
    .filter(u => !st || u.status === st)
    .filter(u => !q || `${u.name} ${u.email} ${names.customer(u.customer_id)}`.toLowerCase().includes(q.toLowerCase()))

  async function setStatus(u: ProductUser, status: ProductUser['status']) {
    const p = names.product(u.product_id)
    if (p && p.connector !== 'none') {
      const r = await callConnector(p.id, status === 'suspended' ? 'suspend_user' : 'restore_user', { user: u.external_id || u.email })
      if (!r.ok) throw new Error(r.message ?? `${p.name} refused the change.`)
    }
    await admin.change<ProductUser>('product_users', u.id, { status })
    return status === 'suspended' ? 'Suspended' : 'Restored'
  }
  async function resetPassword(u: ProductUser) {
    const r = await callConnector(u.product_id, 'reset_password', { user: u.external_id || u.email })
    if (!r.ok) throw new Error(r.message ?? 'The product refused the reset.')
    toast(`Reset link sent to ${u.email}`)
  }

  return (
    <div className={embedded ? '' : 'page wide'}>
      <PHead title="Product users" count={list.length} sub="Everyone who uses an ESMNT product." embedded={embedded}>
        <input type="search" className="input" placeholder="Search name, email or company" value={q} onChange={e => setQ(e.target.value)} />
        {!productId && <ProductPick value={pick} onChange={setPick} />}
        <div className="crmseg" role="group" aria-label="Status">
          {(['', 'active', 'invited', 'suspended'] as const).map(s => <button key={s} className={st === s ? 'on' : ''} onClick={() => setSt(s)}>{s ? s[0].toUpperCase() + s.slice(1) : 'All'}</button>)}
        </div>
      </PHead>
      {list.length ? (
        <div className="crmtable">
          <table>
            <thead><tr><th>Person</th>{!pid && <th>Product</th>}<th>Company</th><th>Role</th><th>Status</th><th>Last seen</th>{me.can.productAdmin && <th />}</tr></thead>
            <tbody>
              {list.slice(0, 300).map(u => {
                const p = names.product(u.product_id)
                return (
                  <tr key={u.id} className="static">
                    <td><b>{u.name || '–'}</b><span className="sub">{u.email}</span></td>
                    {!pid && <td><ProductTag p={p} /></td>}
                    <td>{names.customer(u.customer_id)}</td>
                    <td>{u.role}</td>
                    <td><Pill tone={u.status === 'active' ? 'good' : u.status === 'suspended' ? 'bad' : 'info'}>{u.status[0].toUpperCase() + u.status.slice(1)}</Pill></td>
                    <td>{u.last_seen_at ? whenText(u.last_seen_at) : 'Never'}</td>
                    {me.can.productAdmin && (
                      <td><div className="pactions">
                        {p?.connector !== 'none' && u.status === 'active' && <ConfirmButton className="satbtn" run={() => resetPassword(u)} done="Sent">reset password</ConfirmButton>}
                        {u.status !== 'suspended'
                          ? <ConfirmButton className="satbtn" confirm={`Suspend ${u.name || u.email}?`} run={() => setStatus(u, 'suspended')} done="Suspended">suspend</ConfirmButton>
                          : <ConfirmButton className="satbtn" run={() => setStatus(u, 'active')} done="Restored">restore</ConfirmButton>}
                      </div></td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : <Empty>{q || st ? 'Nobody matches.' : 'No product users on record yet. A live connector fills this in from the product.'}</Empty>}
      {list.length > 300 && <p className="muted" style={{ fontSize: 'var(--fs-sm)' }}>Showing the first 300 of {list.length}. Search to narrow it down.</p>}
    </div>
  )
}
