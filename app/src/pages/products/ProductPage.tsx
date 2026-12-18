// ESMNT OS · built on Quasar by Haze
import { useState } from 'react'
import { Navigate, useParams, useSearchParams } from 'react-router'
import { useMe } from '../../lib/auth'
import { callConnector, useFlags, usePlans, useProductAdmin, useProductUsers, useReleases, useSubscriptions, useSupport } from '../../data/products'
import { STATUS_NAMES, mrr, paying, usd0, type Product, type ProductStatus } from '../../domain/products'
import { ask } from '../../components/Ask'
import { ConfirmButton } from '../../components/ConfirmButton'
import { toast } from '../../components/Toast'
import { Kpi, Pill, StatusChip, dateText, useNames, type CSSVars } from './parts'
import { Customers } from './Customers'
import { Billing } from './Billing'
import { ProductUsers } from './ProductUsers'
import { Flags } from './Flags'
import { Support } from './Support'
import { Releases } from './Releases'
import { Audit } from './Audit'
import { ProductTeam } from './Team'
import { ProductSales } from './ProductSales'
import { useTeam } from '../../data/products'

const TABS = ['overview', 'sales', 'team', 'customers', 'billing', 'users', 'flags', 'support', 'releases', 'audit'] as const
type Tab = typeof TABS[number]
const TAB_NAMES: Record<Tab, string> = { overview: 'Overview', sales: 'Sales', team: 'Team', customers: 'Customers', billing: 'Billing', users: 'Users', flags: 'Feature flags', support: 'Support', releases: 'Releases & status', audit: 'Audit log' }

/* One product's own page: what it is, where it runs, its connector, and every back-office list
   filtered to it. Opened from a Portfolio card (/products/p/:id). */
export function ProductPage() {
  const { id = '' } = useParams()
  const me = useMe()
  const names = useNames()
  const [params, setParams] = useSearchParams()
  const p = names.product(id)
  const subs = (useSubscriptions(me.can.billing).data ?? []).filter(s => s.product_id === id)
  const users = (useProductUsers().data ?? []).filter(u => u.product_id === id)
  const tickets = (useSupport().data ?? []).filter(t => t.product_id === id && (t.status === 'open' || t.status === 'pending'))
  const flags = (useFlags().data ?? []).filter(f => f.product_id === id)
  const releases = (useReleases().data ?? []).filter(r => r.product_id === id)
  const plans = (usePlans(me.can.billing).data ?? []).filter(pl => pl.product_id === id)
  const team = (useTeam().data ?? []).filter(t => t.product_id === id)
  const tab = (TABS as readonly string[]).includes(params.get('tab') ?? '') ? params.get('tab') as Tab : 'overview'
  if (!names.products.length) return null
  if (!p) return <Navigate to="/products/portfolio" replace />

  const counts: Partial<Record<Tab, number>> = { team: team.length, customers: new Set(subs.map(s => s.customer_id)).size, users: users.length, flags: flags.length, support: tickets.length, releases: releases.length }
  const tabs = TABS.filter(t => (t !== 'billing' || me.can.billing) && (t !== 'audit' || me.can.billing || me.can.productAdmin) && (t !== 'customers' || me.can.products))
  const go = (t: Tab) => setParams(q => { q.set('tab', t); q.delete('t'); return q }, { replace: true })
  const lastRelease = releases.find(r => r.kind === 'release')
  const incidents = releases.filter(r => r.kind === 'incident' && r.status !== 'done')

  return (
    <div className="page wide" style={{ '--pc': p.colour } as CSSVars}>
      <header className="phero">
        <span className="plogo" aria-hidden="true">{p.name[0]}</span>
        <div>
          <h1>{p.name} <StatusChip status={p.status} /></h1>
          <p>{p.tagline}</p>
        </div>
        <span className="sp" />
        {p.url && <a className="btn ghost" href={p.url} target="_blank" rel="noreferrer">Open site</a>}
        {p.admin_url && <a className="btn ghost" href={p.admin_url} target="_blank" rel="noreferrer">Product admin</a>}
        {me.can.productAdmin && <EditProduct p={p} />}
      </header>
      <div className="prodtabs" role="tablist" aria-label={`${p.name} sections`}>
        {tabs.map(t => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => go(t)}>{TAB_NAMES[t]}{counts[t] ? <b>{counts[t]}</b> : null}</button>)}
      </div>
      {tab === 'overview' && (
        <>
          <div className="pkpis">
            {me.can.billing && <Kpi label="MRR" value={usd0(mrr(subs))} sub={`${subs.filter(paying).length} paying, ${subs.filter(s => s.status === 'trial').length} on trial`} />}
            <Kpi label="Users" value={users.length.toLocaleString('en-US')} sub={`${users.filter(u => u.status === 'active').length} active`} />
            <Kpi label="Open support" value={String(tickets.length)} tone={tickets.some(t => t.priority === 'urgent') ? 'bad' : undefined} />
            <Kpi label="Status" value={incidents.length ? 'Incident' : 'Running'} tone={incidents.length ? 'bad' : 'good'} sub={incidents[0]?.title ?? (lastRelease ? `v${lastRelease.version} on ${dateText(lastRelease.happened_on)}` : 'No releases logged')} />
          </div>
          <div className="pcols">
            <div>
              {me.can.billing && (
                <section className="psect">
                  <h2>Plans</h2>
                  {plans.length ? (
                    <div className="pplans">
                      {plans.map(pl => (
                        <div key={pl.id} className={`pplan${pl.active ? '' : ' off'}`}>
                          <b>{pl.name}</b>
                          <div className="price">{pl.billing === 'custom' ? 'Custom' : usd0(pl.price_usd)} <small>{pl.billing === 'month' ? '/month' : pl.billing === 'year' ? '/year' : ''}</small></div>
                          <small className="muted">{subs.filter(s => s.plan_id === pl.id && s.status !== 'cancelled').length} on it</small>
                        </div>
                      ))}
                    </div>
                  ) : <p className="muted" style={{ margin: 0 }}>No plans yet. Add them under Billing.</p>}
                </section>
              )}
              <section className="psect">
                <h2>Recent releases and incidents</h2>
                {releases.slice(0, 5).map(r => (
                  <div key={r.id} style={{ display: 'flex', gap: 8, padding: '6px 0', borderTop: '1px solid var(--line)', fontSize: 'var(--fs-sm)', alignItems: 'center' }}>
                    <span className="muted" style={{ width: 96 }}>{dateText(r.happened_on)}</span>
                    <span style={{ flex: 1 }}>{r.version && <span className="pmono">v{r.version} </span>}{r.title}</span>
                    <Pill tone={r.kind === 'incident' ? (r.status === 'done' ? 'good' : 'bad') : r.kind === 'maintenance' ? 'warn' : 'good'}>{r.kind}</Pill>
                  </div>
                ))}
                {!releases.length && <p className="muted" style={{ margin: 0 }}>Nothing logged yet.</p>}
              </section>
            </div>
            <div>
              <Connector p={p} />
              <section className="psect">
                <h2>Facts</h2>
                <dl className="prfacts">
                  <dt>Category</dt><dd>{p.category || '–'}</dd>
                  <dt>Site</dt><dd>{p.url ? <a href={p.url} target="_blank" rel="noreferrer">{p.url.replace(/^https?:\/\//, '')}</a> : '–'}</dd>
                  <dt>Runs on</dt><dd>{p.stack === 'supabase' ? 'Supabase' : p.stack === 'gcp' ? 'Google Cloud' : p.stack === 'hostinger' ? 'Hostinger' : 'Not recorded'}</dd>
                  <dt>Version</dt><dd>{p.version || lastRelease?.version || '–'}</dd>
                  <dt>Product owner</dt><dd>{names.person(p.owner_id)}</dd>
                  <dt>Launched</dt><dd>{dateText(p.launched_on)}</dd>
                  <dt>Domain renews</dt><dd>{dateText(p.domain_expires)}</dd>
                  <dt>SSL expires</dt><dd>{dateText(p.ssl_expires)}</dd>
                </dl>
                {p.notes && <p style={{ margin: '12px 0 0', fontSize: 'var(--fs-sm)', whiteSpace: 'pre-wrap' }}>{p.notes}</p>}
              </section>
            </div>
          </div>
        </>
      )}
      {tab === 'sales' && <ProductSales productId={id} />}
      {tab === 'team' && <ProductTeam productId={id} />}
      {tab === 'customers' && <Customers productId={id} embedded />}
      {tab === 'billing' && <Billing productId={id} embedded />}
      {tab === 'users' && <ProductUsers productId={id} embedded />}
      {tab === 'flags' && <Flags productId={id} embedded />}
      {tab === 'support' && <Support productId={id} embedded />}
      {tab === 'releases' && <Releases productId={id} embedded />}
      {tab === 'audit' && <Audit productId={id} embedded />}
    </div>
  )
}

/* The live link to the product. Without one, everything here is a record kept by hand; with one,
   users, usage and health come from the product itself through the product-admin function. */
function Connector({ p }: { p: Product }) {
  const me = useMe()
  const [last, setLast] = useState<string | null>(null)
  if (p.connector === 'none') return (
    <section className="psect pconn">
      <h2>Connector <span className="sp" /><Pill>Records only</Pill></h2>
      <p>{p.name} is not connected yet, so customers, users and tickets here are records kept by hand. Connecting it lets ESMNT OS read its users and usage and suspend or reset accounts inside {p.name} itself.</p>
    </section>
  )
  return (
    <section className="psect pconn">
      <h2>Connector <span className="sp" /><Pill tone="info">{p.connector === 'supabase' ? 'Supabase' : 'API'}</Pill></h2>
      <p>ESMNT OS reaches {p.name} through the product-admin function, which holds {p.name}'s admin key on the server. Your browser never sees it, and every call is written to the audit log.</p>
      {last && <p><b>Last check:</b> {last}</p>}
      {me.can.productAdmin && (
        <div className="row">
          <ConfirmButton className="btn ghost mini" done="Checked" run={async () => { const r = await callConnector(p.id, 'health'); setLast(r.message ?? (r.ok ? 'Reachable' : 'Not reachable')); if (!r.ok) throw new Error(r.message ?? 'Not reachable') }}>Check connection</ConfirmButton>
          <ConfirmButton className="btn ghost mini" done="Synced" run={async () => { const r = await callConnector(p.id, 'sync_users'); setLast(r.message ?? 'Users synced'); if (!r.ok) throw new Error(r.message ?? 'Sync failed') }}>Sync users</ConfirmButton>
        </div>
      )}
    </section>
  )
}

function EditProduct({ p }: { p: Product }) {
  const admin = useProductAdmin()
  const me = useMe()
  async function edit() {
    const v = await ask({
      title: `Edit ${p.name}`, ok: 'Save',
      fields: [
        { name: 'tagline', label: 'One line', value: p.tagline },
        { name: 'category', label: 'Category', value: p.category, pair: true },
        { name: 'status', label: 'Status', type: 'select', value: p.status, pair: true, options: (Object.keys(STATUS_NAMES) as ProductStatus[]).map(s => ({ value: s, label: STATUS_NAMES[s] })) },
        { name: 'url', label: 'Public site', value: p.url, pair: true },
        { name: 'admin_url', label: "Product's own admin", value: p.admin_url, pair: true },
        { name: 'version', label: 'Current version', value: p.version, pair: true },
        { name: 'owner_id', label: 'Product owner', type: 'select', value: p.owner_id ?? '', pair: true, options: [{ value: '', label: 'Nobody yet' }, ...me.people.map(x => ({ value: x.id, label: x.alias || x.name }))] },
        { name: 'domain_expires', label: 'Domain renews', type: 'date', value: p.domain_expires ?? '', pair: true },
        { name: 'ssl_expires', label: 'SSL expires', type: 'date', value: p.ssl_expires ?? '', pair: true },
        { name: 'notes', label: 'Notes', type: 'textarea', value: p.notes },
      ],
    })
    if (!v) return
    await admin.change<Product>('products', p.id, {
      ...v, status: v.status as ProductStatus, owner_id: v.owner_id || null,
      domain_expires: v.domain_expires || null, ssl_expires: v.ssl_expires || null, updated_at: new Date().toISOString(),
    }).then(() => toast('Saved')).catch(e => toast((e as Error).message))
  }
  return <button className="btn ghost" onClick={edit}>Edit</button>
}
