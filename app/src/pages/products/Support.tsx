// ESMNT OS · built on Quasar by Haze
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useMe } from '../../lib/auth'
import { useProductAdmin, useSupport, useSupportReplies } from '../../data/products'
import { PRIORITY_NAMES, SUPPORT_NAMES, sortSupport, type SupportReply, type SupportStatus, type SupportTicket, type TicketPriority } from '../../domain/products'
import { whenText } from '../../domain/dates'
import { ask } from '../../components/Ask'
import { toast } from '../../components/Toast'
import { Empty, PHead, Pill, ProductPick, ProductTag, useNames } from './parts'

const prTone = (p: TicketPriority) => (p === 'urgent' ? 'bad' : p === 'high' ? 'warn' : '')
const stTone = (s: SupportStatus) => (s === 'open' ? 'warn' : s === 'pending' ? 'info' : s === 'solved' ? 'good' : '')

/* Products › Support. One inbox for every product's customers. Open and urgent first; a ticket
   opens beside the list with its thread, internal notes and who has it. */
export function Support({ productId, embedded }: { productId?: string; embedded?: boolean }) {
  const me = useMe()
  const names = useNames()
  const all = useSupport().data ?? []
  const admin = useProductAdmin()
  const [params, setParams] = useSearchParams()
  const [pick, setPick] = useState('')
  const [view, setView] = useState<'open' | 'mine' | 'all'>('open')
  const pid = productId ?? pick
  const list = sortSupport(all.filter(t => !pid || t.product_id === pid)
    .filter(t => view === 'all' || (view === 'mine' ? t.assignee === me.person?.id && t.status !== 'closed' : t.status === 'open' || t.status === 'pending')))
  const openId = params.get('t')
  const current = all.find(t => t.id === openId) ?? null
  const choose = (id: string | null) => setParams(p => { if (id) p.set('t', id); else p.delete('t'); return p }, { replace: true })

  async function raise() {
    const v = await ask({
      title: 'Log a support ticket', ok: 'Log it',
      fields: [
        { name: 'product_id', label: 'Product', type: 'select', value: pid, options: names.products.map(p => ({ value: p.id, label: p.name })) },
        { name: 'customer_id', label: 'Customer', type: 'select', options: [{ value: '', label: 'Not a customer yet' }, ...names.customers.map(c => ({ value: c.id, label: c.name }))] },
        { name: 'requester_email', label: 'From (email)', type: 'email' },
        { name: 'subject', label: 'Subject', required: true },
        { name: 'body', label: 'What they said', type: 'textarea' },
        { name: 'priority', label: 'Priority', type: 'select', value: 'normal', options: (Object.keys(PRIORITY_NAMES) as TicketPriority[]).map(p => ({ value: p, label: PRIORITY_NAMES[p] })) },
      ],
    })
    if (!v) return
    await admin.add<SupportTicket>('support_tickets', { ...v, customer_id: v.customer_id || null, priority: v.priority as TicketPriority, status: 'open', assignee: me.person?.id ?? null, updated_at: new Date().toISOString() })
      .then(() => toast('Ticket logged')).catch(e => toast((e as Error).message))
  }

  return (
    <div className={embedded ? '' : 'page wide'}>
      <PHead title="Support" count={list.length} sub="Every product's customer tickets in one inbox." embedded={embedded}>
        {!productId && <ProductPick value={pick} onChange={setPick} />}
        <div className="crmseg" role="group" aria-label="Show">
          {([['open', 'Open'], ['mine', 'Mine'], ['all', 'All']] as const).map(([k, n]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{n}</button>)}
        </div>
        {me.can.productAdmin && <button className="btn" onClick={raise}>Log ticket</button>}
      </PHead>
      <div className="psplit">
        {list.length ? (
          <div className="plist">
            {list.map(t => (
              <button key={t.id} className={`item${t.id === openId ? ' on' : ''}`} onClick={() => choose(t.id)}>
                <span className="top"><span className="pmono">#{t.ref}</span><b>{t.subject}</b>{t.priority !== 'normal' && <Pill tone={prTone(t.priority)}>{PRIORITY_NAMES[t.priority]}</Pill>}</span>
                <span className="meta">{!pid && <ProductTag p={names.product(t.product_id)} small />}<span>{names.customer(t.customer_id)}</span><span style={{ flex: 1 }} /><Pill tone={stTone(t.status)}>{SUPPORT_NAMES[t.status]}</Pill><time>{whenText(t.created_at)}</time></span>
              </button>
            ))}
          </div>
        ) : <Empty>{view === 'open' ? 'No open tickets. Nice.' : 'Nothing here.'}</Empty>}
        {current ? <TicketView t={current} /> : list.length > 0 && <Empty>Pick a ticket to read it.</Empty>}
      </div>
    </div>
  )
}

function TicketView({ t }: { t: SupportTicket }) {
  const me = useMe()
  const names = useNames()
  const replies = (useSupportReplies().data ?? []).filter(r => r.ticket_id === t.id)
  const admin = useProductAdmin()
  const [body, setBody] = useState('')
  const [internal, setInternal] = useState(false)
  const [busy, setBusy] = useState(false)
  const edit = me.can.productAdmin
  const set = (patch: Partial<SupportTicket>) => admin.change<SupportTicket>('support_tickets', t.id, { ...patch, updated_at: new Date().toISOString() }).catch(e => toast((e as Error).message))

  async function send(solve = false) {
    if (!body.trim()) return
    setBusy(true)
    try {
      await admin.add<SupportReply>('support_replies', { ticket_id: t.id, author_id: me.person?.id ?? null, body: body.trim(), internal })
      if (!internal) await set({ status: solve ? 'solved' : 'pending' })
      setBody('')
      toast(internal ? 'Note added' : solve ? 'Replied and solved' : 'Reply sent')
    } catch (e) { toast((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <section className="psect" style={{ margin: 0 }}>
      <h2><span className="pmono">#{t.ref}</span> {t.subject}</h2>
      <dl className="prfacts">
        <dt>Product</dt><dd><ProductTag p={names.product(t.product_id)} /></dd>
        <dt>Customer</dt><dd>{names.customer(t.customer_id)}{t.requester_email ? ` · ${t.requester_email}` : ''}</dd>
        <dt>Status</dt><dd>{edit ? <select className="input" value={t.status} onChange={e => set({ status: e.target.value as SupportStatus })}>{(Object.keys(SUPPORT_NAMES) as SupportStatus[]).map(s => <option key={s} value={s}>{SUPPORT_NAMES[s]}</option>)}</select> : SUPPORT_NAMES[t.status]}</dd>
        <dt>Priority</dt><dd>{edit ? <select className="input" value={t.priority} onChange={e => set({ priority: e.target.value as TicketPriority })}>{(Object.keys(PRIORITY_NAMES) as TicketPriority[]).map(s => <option key={s} value={s}>{PRIORITY_NAMES[s]}</option>)}</select> : PRIORITY_NAMES[t.priority]}</dd>
        <dt>With</dt><dd>{edit ? <select className="input" value={t.assignee ?? ''} onChange={e => set({ assignee: e.target.value || null })}><option value="">Nobody</option>{me.people.map(p => <option key={p.id} value={p.id}>{p.alias || p.name}</option>)}</select> : names.person(t.assignee)}</dd>
        <dt>Raised</dt><dd>{whenText(t.created_at)}</dd>
      </dl>
      <div className="pthread">
        {t.body && <div className="pmsg"><header><b>{t.requester_email || names.customer(t.customer_id)}</b><time>{whenText(t.created_at)}</time></header><p>{t.body}</p></div>}
        {replies.map(r => (
          <div key={r.id} className={`pmsg${r.internal ? ' internal' : ''}`}>
            <header><b>{names.person(r.author_id)}</b>{r.internal && <span>internal note</span>}<span style={{ flex: 1 }} /><time>{whenText(r.created_at)}</time></header>
            <p>{r.body}</p>
          </div>
        ))}
      </div>
      <div className="preply">
        <textarea className="input" placeholder={internal ? 'A note only ESMNT staff see' : 'Reply to the customer'} value={body} onChange={e => setBody(e.target.value)} />
        <div className="row">
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 'var(--fs-sm)' }}><input type="checkbox" checked={internal} onChange={e => setInternal(e.target.checked)} /> Internal note</label>
          <span style={{ flex: 1 }} />
          {!internal && edit && <button className="btn ghost" disabled={busy || !body.trim()} onClick={() => send(true)}>Reply and solve</button>}
          <button className="btn" disabled={busy || !body.trim()} onClick={() => send(false)}>{internal ? 'Add note' : 'Send reply'}</button>
        </div>
        {!internal && <small className="muted">Replies are kept here. Emailing them to the customer starts once the support address is connected.</small>}
      </div>
    </section>
  )
}
