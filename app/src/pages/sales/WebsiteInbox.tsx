// Quasar · designed and built by Haze
import { useState } from 'react'
import { useMe } from '../../lib/auth'
import { useWebAdmin, useWebMessages, type WebMessage, type WebStatus } from '../../data/website'
import { whenText } from '../../domain/dates'
import { toast } from '../../components/Toast'
import { ListSkeleton } from '../../components/Skeleton'
import '../../styles/ops.css'
import '../../styles/notices.css'
import '../../styles/it.css'

/* HR › Website inbox. What people send through the Legacy website's forms (contact for now),
   newest first. Job applications are not here: they land in HR › Recruitment as new applications.
   Anything the bot check doubted waits under Spam instead of the inbox. */
const VIEWS: { id: WebStatus; name: string }[] = [
  { id: 'new', name: 'Inbox' }, { id: 'handled', name: 'Handled' }, { id: 'spam', name: 'Spam' },
]
const STATE: Record<WebStatus, { css: string; name: string }> = {
  new: { css: 'open', name: 'new' }, handled: { css: 'done', name: 'handled' }, spam: { css: 'rejected', name: 'spam' },
}
const pretty = (k: string) => k.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())

export function WebsiteInbox() {
  const me = useMe()
  const q = useWebMessages()
  const admin = useWebAdmin()
  const [view, setView] = useState<WebStatus>('new')
  const all = q.data ?? []
  const list = all.filter(m => m.status === view)
  const count = (s: WebStatus) => all.filter(m => m.status === s).length
  const name = (id: string | null) => (id ? me.everyone.find(p => p.id === id)?.name ?? id : '')
  const oops = (e: Error) => toast(e.message)
  const mark = (m: WebMessage, s: WebStatus) => admin.mark(m, s, me.person!.id).catch(oops)

  return (
    <div className="page wide">
      <div className="tbar">
        <div className="tdayhead"><b>Website inbox</b><small>Messages from the forms on the ESMNT website. Job applications go to HR › Recruitment.</small></div>
        <div className="tchips">
          {VIEWS.map(v => (
            <button key={v.id} type="button" className={`chip${view === v.id ? ' warn' : ''}`} onClick={() => setView(v.id)} aria-pressed={view === v.id}>
              {v.name} <b>{count(v.id)}</b>
            </button>
          ))}
        </div>
      </div>
      <div className="annlist">
        {q.isLoading ? <ListSkeleton rows={4} /> : list.length ? list.map(m => (
          <article key={m.id} className={`tkcard${m.status !== 'new' ? ' closed' : ''}`}>
            <div className="tkhead">
              <span className={`st ${STATE[m.status].css}`}>{STATE[m.status].name}</span>
              {m.form !== 'contact' && <span className="flag soft">{m.form}</span>}
              <b>{m.name || 'No name given'}</b><time title={new Date(m.created_at).toLocaleString()}>{whenText(m.created_at)}</time>
            </div>
            {m.message && <p>{m.message}</p>}
            {Object.keys(m.data).length > 0 && (
              <dl className="tkmeta" style={{ flexWrap: 'wrap', gap: '4px 14px' }}>
                {Object.entries(m.data).map(([k, v]) => <div key={k}><dt style={{ display: 'inline' }}>{pretty(k)}: </dt><dd style={{ display: 'inline', margin: 0 }}>{v}</dd></div>)}
              </dl>
            )}
            <div className="tkmeta">
              {m.email && <a href={`mailto:${m.email}`}>{m.email}</a>}
              {m.phone && <a href={`tel:${m.phone.replace(/[^\d+]/g, '')}`}>{m.phone}</a>}
              {m.handled_by && <span>· {m.status === 'spam' ? 'marked spam' : 'handled'} by {name(m.handled_by)}</span>}
              <span className="sp" />
              {m.status === 'new' && <button className="satbtn on" onClick={() => mark(m, 'handled')}>mark handled</button>}
              {m.status === 'new' && <button className="satbtn" onClick={() => mark(m, 'spam')}>spam</button>}
              {m.status !== 'new' && <button className="satbtn" onClick={() => mark(m, 'new')}>back to inbox</button>}
              {m.status === 'spam' && <button className="satbtn" onClick={() => admin.remove(m).catch(oops)}>delete</button>}
            </div>
          </article>
        )) : <p className="tnote">{view === 'new' ? 'Nothing new from the website.' : `Nothing under ${VIEWS.find(v => v.id === view)!.name}.`}</p>}
      </div>
    </div>
  )
}
