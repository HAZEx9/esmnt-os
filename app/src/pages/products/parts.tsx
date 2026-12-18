// ESMNT OS · built on Quasar by Haze
import type { CSSProperties, ReactNode } from 'react'
import { useMe } from '../../lib/auth'
import { useCustomers, useProducts } from '../../data/products'
import { STATUS_NAMES, type Product } from '../../domain/products'
import '../../styles/crmlist.css'
import '../../styles/products.css'

/** a product's colour dot and name */
export function ProductTag({ p, small = false }: { p: Product | undefined; small?: boolean }) {
  if (!p) return <span className="muted">–</span>
  return <span className={`prtag${small ? ' small' : ''}`}><i style={{ background: p.colour }} aria-hidden="true" />{p.name}</span>
}

export function StatusChip({ status }: { status: Product['status'] }) {
  return <span className={`pstat ${status}`}>{STATUS_NAMES[status]}</span>
}

/** a coloured chip for any small state: good, warn, bad or plain */
export function Pill({ tone = '', children }: { tone?: '' | 'good' | 'warn' | 'bad' | 'info'; children: ReactNode }) {
  return <span className={`ppill ${tone}`}>{children}</span>
}

/** names for ids: products, customers and people */
export function useNames() {
  const me = useMe()
  const products = useProducts().data ?? []
  const customers = useCustomers().data ?? []
  return {
    products,
    customers,
    product: (id: string | null | undefined) => products.find(p => p.id === id),
    customer: (id: string | null | undefined) => customers.find(c => c.id === id)?.name ?? '–',
    person: (id: string | null | undefined) => (id ? me.everyone.find(p => p.id === id)?.alias || me.everyone.find(p => p.id === id)?.name || id : '–'),
  }
}

/** the header used by every Products page; inside a product's own page it shrinks to a toolbar */
export function PHead({ title, count, sub, embedded, children }: { title: string; count?: number; sub?: string; embedded?: boolean; children?: ReactNode }) {
  if (embedded) return children ? <div className="crmbar">{children}</div> : null
  return (
    <header className="crmhead">
      <div style={{ flex: 1, minWidth: 220 }}>
        <h1>{title}{count !== undefined && <span className="crmn">{count}</span>}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </header>
  )
}

/** pick one product or all of them */
export function ProductPick({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const products = useProducts().data ?? []
  return (
    <select className="input" value={value} onChange={e => onChange(e.target.value)} aria-label="Product">
      <option value="">All products</option>
      {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
  )
}

export function Kpi({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'warn' | 'bad' }) {
  return (
    <div className={`pkpi${tone ? ` ${tone}` : ''}`}>
      <span>{label}</span>
      <b className="numpop" key={value}>{value}</b>
      {sub && <small>{sub}</small>}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="pempty">{children}</p>
}

/** a side panel over the page, for one record */
export function Drawer({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  return (
    <div className="pdrawer-back" onClick={onClose}>
      <aside className="pdrawer" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
        <header><h2>{title}</h2><button className="btn ghost mini" onClick={onClose}>Close</button></header>
        <div className="pdrawer-body">{children}</div>
      </aside>
    </div>
  )
}

export const dateText = (d: string | null | undefined) =>
  d ? new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '–'

/** inline style with CSS custom properties (the product colour, --pc) */
export type CSSVars = CSSProperties & Record<`--${string}`, string>
