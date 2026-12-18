// ESMNT OS · built on Quasar by Haze
import { useNavigate } from 'react-router'
import { useMe } from '../../lib/auth'
import { useProducts, useProductUsers, useReleases, useSubscriptions, useSupport } from '../../data/products'
import { dueSoon, mrr, paying, usd0 } from '../../domain/products'
import { todayYmd } from '../../domain/dates'
import { Empty, Kpi, PHead, StatusChip, useNames, type CSSVars } from './parts'
import { ListSkeleton } from '../../components/Skeleton'

/* Products › Portfolio. Every ESMNT product on one screen: where it stands, what it earns, who
   uses it and what is open. A card opens the product's own page. */
export function Portfolio() {
  const me = useMe()
  const nav = useNavigate()
  const { products } = useNames()
  const subs = useSubscriptions(me.can.billing).data ?? []
  const tickets = useSupport().data ?? []
  const users = useProductUsers().data ?? []
  const releases = useReleases().data ?? []
  const loading = useProducts().isLoading
  const today = todayYmd()

  const open = tickets.filter(t => t.status === 'open' || t.status === 'pending')
  const incidents = releases.filter(r => r.kind === 'incident' && r.status !== 'done')
  const customersPaying = new Set(subs.filter(paying).map(s => s.customer_id)).size
  const trials = subs.filter(s => s.status === 'trial').length
  const total = mrr(subs)

  return (
    <div className="page wide">
      <PHead title="Portfolio" count={products.length} sub="Every ESMNT product, what it earns and what needs attention." />
      <div className="pkpis">
        {me.can.billing && <Kpi label="Monthly recurring revenue" value={usd0(total)} sub={`${usd0(total * 12)} a year`} />}
        {me.can.billing && <Kpi label="Paying customers" value={String(customersPaying)} sub={`${trials} on trial`} />}
        {me.can.billing && <Kpi label="Renewals in 30 days" value={String(dueSoon(subs, today).length)} sub="trials ending included" />}
        <Kpi label="Open support" value={String(open.length)} sub={`${open.filter(t => t.priority === 'urgent').length} urgent`} tone={open.some(t => t.priority === 'urgent') ? 'bad' : undefined} />
        <Kpi label="Open incidents" value={String(incidents.length)} tone={incidents.length ? 'bad' : 'good'} sub={incidents.length ? incidents.map(i => i.title).join(', ') : 'All products running'} />
        <Kpi label="Product users" value={users.length.toLocaleString('en-US')} sub={`${users.filter(u => u.status === 'suspended').length} suspended`} />
      </div>
      {loading ? <ListSkeleton rows={3} /> : products.length ? (
        <div className="pgrid">
          {products.map(p => {
            const ps = subs.filter(s => s.product_id === p.id)
            const pt = open.filter(t => t.product_id === p.id)
            const inc = incidents.filter(i => i.product_id === p.id)
            return (
              <button key={p.id} className="prcard" style={{ '--pc': p.colour } as CSSVars} onClick={() => nav(`/products/p/${p.id}`)}>
                <header>
                  <span className="plogo" aria-hidden="true">{p.name[0]}</span>
                  <span><h3>{p.name}</h3><small>{p.category}</small></span>
                  <StatusChip status={p.status} />
                </header>
                <p>{p.tagline}</p>
                <dl>
                  {me.can.billing ? <div><dt>MRR</dt><dd>{usd0(mrr(ps))}</dd></div> : <div><dt>Users</dt><dd>{users.filter(u => u.product_id === p.id).length}</dd></div>}
                  <div><dt>Customers</dt><dd>{me.can.billing ? new Set(ps.filter(s => s.status !== 'cancelled').map(s => s.customer_id)).size : '–'}</dd></div>
                  <div><dt>Open tickets</dt><dd>{pt.length}</dd></div>
                </dl>
                <footer>
                  {inc.length ? <span style={{ color: 'var(--bad)' }}>● {inc.length} open incident{inc.length > 1 ? 's' : ''}</span> : <span>{p.url ? p.url.replace(/^https?:\/\//, '') : 'No public site yet'}</span>}
                  <span className="sp" />
                  <span>{p.connector === 'none' ? 'Records only' : 'Live connector'}</span>
                </footer>
              </button>
            )
          })}
        </div>
      ) : <Empty>No products yet. Someone with Run products can add the first one.</Empty>}
    </div>
  )
}
