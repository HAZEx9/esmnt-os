// ESMNT OS · built on Quasar by Haze
import { useMemo, useState } from 'react'
import { useMe } from '../../lib/auth'
import { useProductAdmin, useProductUsers, useSubscriptions, useSupport } from '../../data/products'
import { HEALTH_NAMES, SUB_NAMES, SUPPORT_NAMES, mrr, suggestedHealth, usd0, type Customer, type Health } from '../../domain/products'
import { todayYmd } from '../../domain/dates'
import { ask } from '../../components/Ask'
import { toast } from '../../components/Toast'
import { Drawer, Empty, PHead, Pill, ProductTag, dateText, useNames } from './parts'

const healthTone = (h: Health) => (h === 'good' ? 'good' : h === 'watch' ? 'warn' : 'bad')

/* Products › Customers. Every company that uses an ESMNT product, across all products: what they
   pay, how healthy they look, who owns the account. One customer can hold several products. */
export function Customers({ productId, embedded }: { productId?: string; embedded?: boolean }) {
  const me = useMe()
  const names = useNames()
  const subs = useSubscriptions(me.can.billing).data ?? []
  const tickets = useSupport().data ?? []
  const admin = useProductAdmin()
  const [q, setQ] = useState('')
  const [health, setHealth] = useState<'' | Health>('')
  const [open, setOpen] = useState<string | null>(null)
  const today = todayYmd()
  const canEdit = me.can.billing || me.can.productAdmin

  const list = useMemo(() => names.customers
    .filter(c => !productId || subs.some(s => s.customer_id === c.id && s.product_id === productId) || tickets.some(t => t.customer_id === c.id && t.product_id === productId))
    .filter(c => !health || c.health === health)
    .filter(c => !q || `${c.name} ${c.domain} ${c.contact_name} ${c.contact_email}`.toLowerCase().includes(q.toLowerCase())),
  [names.customers, subs, tickets, productId, health, q])

  async function addCustomer() {
    const v = await ask({
      title: 'Add a customer', ok: 'Add',
      fields: [
        { name: 'name', label: 'Company name', required: true },
        { name: 'domain', label: 'Website', placeholder: 'example.com', pair: true },
        { name: 'country', label: 'Country', pair: true },
        { name: 'contact_name', label: 'Main contact', pair: true },
        { name: 'contact_email', label: 'Contact email', type: 'email', pair: true },
        { name: 'owner_id', label: 'Account owner', type: 'select', options: [{ value: '', label: 'Nobody yet' }, ...me.people.map(p => ({ value: p.id, label: p.alias || p.name }))] },
      ],
    })
    if (!v) return
    await admin.add<Customer>('customers', { ...v, owner_id: v.owner_id || null, health: 'good' }).then(() => toast('Customer added')).catch(e => toast((e as Error).message))
  }

  const current = names.customers.find(c => c.id === open)
  return (
    <div className={embedded ? '' : 'page wide'}>
      <PHead title="Customers" count={list.length} sub="Every company on an ESMNT product." embedded={embedded}>
        <input type="search" className="input" placeholder="Search customers" value={q} onChange={e => setQ(e.target.value)} />
        <div className="crmseg" role="group" aria-label="Health">
          {(['', 'good', 'watch', 'risk'] as const).map(h => <button key={h} className={health === h ? 'on' : ''} onClick={() => setHealth(h)}>{h ? HEALTH_NAMES[h] : 'All'}</button>)}
        </div>
        {canEdit && <button className="btn" onClick={addCustomer}>Add customer</button>}
      </PHead>
      {list.length ? (
        <div className="crmtable">
          <table>
            <thead><tr><th>Customer</th><th>Products</th><th>Health</th><th>Account owner</th>{me.can.billing && <th className="num">MRR</th>}<th className="num">Open tickets</th></tr></thead>
            <tbody>
              {list.map(c => {
                const cs = subs.filter(s => s.customer_id === c.id && s.status !== 'cancelled')
                const ot = tickets.filter(t => t.customer_id === c.id && (t.status === 'open' || t.status === 'pending')).length
                return (
                  <tr key={c.id} onClick={() => setOpen(c.id)}>
                    <td><b>{c.name}</b><span className="sub">{c.domain || c.contact_email || '–'}{c.country ? ` · ${c.country}` : ''}</span></td>
                    <td>{cs.length ? <span style={{ display: 'flex', gap: 10 }}>{[...new Set(cs.map(s => s.product_id))].map(id => <ProductTag key={id} p={names.product(id)} small />)}</span> : <span className="muted">–</span>}</td>
                    <td><Pill tone={healthTone(c.health)}>{HEALTH_NAMES[c.health]}</Pill></td>
                    <td>{names.person(c.owner_id)}</td>
                    {me.can.billing && <td className="num">{usd0(mrr(cs))}</td>}
                    <td className="num">{ot || '–'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : <Empty>{q || health ? 'No customer matches.' : 'No customers yet.'}</Empty>}
      {current && <CustomerFile c={current} onClose={() => setOpen(null)} suggested={suggestedHealth(current.id, subs, tickets, today)} />}
    </div>
  )
}

function CustomerFile({ c, onClose, suggested }: { c: Customer; onClose: () => void; suggested: Health }) {
  const me = useMe()
  const names = useNames()
  const subs = (useSubscriptions(me.can.billing).data ?? []).filter(s => s.customer_id === c.id)
  const tickets = (useSupport().data ?? []).filter(t => t.customer_id === c.id)
  const users = (useProductUsers().data ?? []).filter(u => u.customer_id === c.id)
  const admin = useProductAdmin()
  const canEdit = me.can.billing || me.can.productAdmin
  const set = (patch: Partial<Customer>) => admin.change<Customer>('customers', c.id, patch).catch(e => toast((e as Error).message))

  return (
    <Drawer title={c.name} onClose={onClose}>
      <section className="psect">
        <h2>Account</h2>
        <dl className="prfacts">
          <dt>Website</dt><dd>{c.domain || '–'}</dd>
          <dt>Country</dt><dd>{c.country || '–'}</dd>
          <dt>Contact</dt><dd>{c.contact_name || '–'}{c.contact_email ? ` · ${c.contact_email}` : ''}</dd>
          <dt>Owner</dt><dd>{canEdit ? (
            <select className="input" value={c.owner_id ?? ''} onChange={e => set({ owner_id: e.target.value || null })}>
              <option value="">Nobody yet</option>{me.people.map(p => <option key={p.id} value={p.id}>{p.alias || p.name}</option>)}
            </select>) : names.person(c.owner_id)}</dd>
          <dt>Health</dt><dd style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {canEdit ? (
              <select className="input" value={c.health} onChange={e => set({ health: e.target.value as Health })}>
                {(['good', 'watch', 'risk'] as const).map(h => <option key={h} value={h}>{HEALTH_NAMES[h]}</option>)}
              </select>) : <Pill tone={healthTone(c.health)}>{HEALTH_NAMES[c.health]}</Pill>}
            {suggested !== c.health && <small className="muted">Money and tickets suggest <b>{HEALTH_NAMES[suggested]}</b>{canEdit && <> · <button className="satbtn" onClick={() => set({ health: suggested })}>use it</button></>}</small>}
          </dd>
          <dt>Customer since</dt><dd>{dateText(c.created_at)}</dd>
        </dl>
      </section>
      {me.can.billing && (
        <section className="psect">
          <h2>Subscriptions <span className="sp" /><b>{usd0(mrr(subs))}/mo</b></h2>
          {subs.length ? subs.map(s => (
            <div key={s.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 0', borderTop: '1px solid var(--line)', fontSize: 'var(--fs-sm)' }}>
              <ProductTag p={names.product(s.product_id)} /><span className="muted">{s.plan_id ?? 'custom'} · {s.seats} seat{s.seats === 1 ? '' : 's'}</span>
              <span style={{ flex: 1 }} /><Pill tone={s.status === 'active' ? 'good' : s.status === 'past_due' ? 'bad' : s.status === 'trial' ? 'info' : ''}>{SUB_NAMES[s.status]}</Pill>
              <b style={{ width: 70, textAlign: 'right' }}>{usd0(s.mrr_usd)}</b>
            </div>
          )) : <p className="muted">No subscriptions.</p>}
        </section>
      )}
      <section className="psect">
        <h2>Support</h2>
        {tickets.length ? tickets.map(t => (
          <div key={t.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 0', borderTop: '1px solid var(--line)', fontSize: 'var(--fs-sm)' }}>
            <span className="pmono">#{t.ref}</span><span style={{ flex: 1 }}>{t.subject}</span><Pill tone={t.status === 'open' ? 'warn' : ''}>{SUPPORT_NAMES[t.status]}</Pill>
          </div>
        )) : <p className="muted">Nothing raised.</p>}
      </section>
      <section className="psect">
        <h2>People using our products <span className="sp" /><small className="muted">{users.length}</small></h2>
        {users.length ? users.slice(0, 12).map(u => (
          <div key={u.id} style={{ display: 'flex', gap: 8, padding: '4px 0', fontSize: 'var(--fs-sm)' }}>
            <span style={{ flex: 1 }}>{u.name || u.email}<span className="muted"> · {u.role}</span></span><ProductTag p={names.product(u.product_id)} small />
          </div>
        )) : <p className="muted">None on record.</p>}
      </section>
      {c.notes && <section className="psect"><h2>Notes</h2><p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{c.notes}</p></section>}
    </Drawer>
  )
}
