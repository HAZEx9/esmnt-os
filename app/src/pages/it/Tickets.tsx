// Quasar · designed and built by Haze
import { useState, type FormEvent } from 'react'
import { useMe } from '../../lib/auth'
import { useDesks } from '../../data/desks'
import { useTicketAdmin, useTickets } from '../../data/tickets'
import { notifyMany } from '../../data/notices'
import { TK_STATES, sortTickets, type Ticket } from '../../domain/floor'
import { canFilePay, isSupervisor } from '../../domain/people'
import { whenText } from '../../domain/dates'
import { toast } from '../../components/Toast'
import '../../styles/ops.css'
import '../../styles/notices.css'
import '../../styles/it.css'
import { ListSkeleton } from '../../components/Skeleton'

/* IT › Tickets. Anyone can raise one; whoever runs the floor picks it up, and the person
   who raised it hears each time it moves. */
export function Tickets() {
  const me = useMe()
  const desks = useDesks().data ?? []
  const q = useTickets()
  const admin = useTicketAdmin()
  const full = me.can.full
  const myId = me.person!.id
  const myName = me.person!.name
  const [composing, setComposing] = useState(false)

  const list = sortTickets((q.data ?? []).filter(t => full || t.created_by === myId))
  const openN = list.filter(t => t.status !== 'done').length
  const name = (id: string) => me.everyone.find(p => p.id === id)?.name ?? id
  const deskName = (id: string | null) => desks.find(d => d.id === id)?.name
  const oops = (e: Error) => toast(e.message)

  async function move(t: Ticket, s: Ticket['status']) { await admin.move(t, s, myName).catch(oops) }

  return (
    <div className="page wide">
      <div className="tbar">
        <div className="tdayhead"><b>Tickets</b><small>{full ? 'Everything raised across the floor.' : 'Tickets you have raised.'}</small></div>
        <button className="btn" onClick={() => setComposing(c => !c)}>Raise a ticket</button>
        <div className="tchips">
          <span className={`chip ${openN ? 'warn' : 'good'}`}>Open <b>{openN}</b></span>
          <span className="chip">All <b>{list.length}</b></span>
        </div>
      </div>
      {composing && <TicketForm onDone={() => setComposing(false)} onSent={async t => {
        await admin.raise(t)
        const d = deskName(t.desk_id)
        /* everyone who runs the floor hears about it */
        const staff = me.people.filter(p => isSupervisor(me.people, p.id) || canFilePay(me.people, p.id)).map(p => p.id)
        await notifyMany(staff, 'ticket', `Ticket: ${t.subject}`, `${myName}${d ? ` - ${d}` : ''}${t.priority === 'high' ? ' - blocking their work' : ''}`, '/it/tickets')
        toast('Ticket sent')
      }} />}
      <div className="annlist">
        {q.isLoading ? <ListSkeleton rows={4} /> : list.length ? list.map(t => (
          <article key={t.id} className={`tkcard${t.status === 'done' ? ' closed' : ''}${t.priority === 'high' && t.status !== 'done' ? ' high' : ''}`}>
            <div className="tkhead">
              <span className={`st ${t.status}`}>{TK_STATES[t.status]}</span>
              {t.priority === 'high' && <span className="flag">blocking</span>}
              <b>{t.subject}</b><time>{whenText(t.created_at)}</time>
            </div>
            {t.body && <p>{t.body}</p>}
            <div className="tkmeta">
              <span>{name(t.created_by)}{deskName(t.desk_id) ? ` · ${deskName(t.desk_id)}` : ''}</span><span className="sp" />
              {full && t.status === 'open' && <button className="satbtn" onClick={() => move(t, 'working')}>pick up</button>}
              {full && t.status === 'working' && <button className="satbtn on" onClick={() => move(t, 'done')}>mark done</button>}
              {full && t.status === 'done' && <button className="satbtn" onClick={() => move(t, 'open')}>reopen</button>}
              {t.created_by === myId && t.status === 'open' && <button className="satbtn" onClick={() => admin.withdraw(t).catch(oops)}>withdraw</button>}
            </div>
          </article>
        )) : <p className="tnote">Nothing raised{full ? '' : ' by you'} yet.</p>}
      </div>
    </div>
  )
}

function TicketForm({ onDone, onSent }: { onDone: () => void; onSent: (t: Pick<Ticket, 'created_by' | 'desk_id' | 'subject' | 'body' | 'priority'>) => Promise<void> }) {
  const me = useMe()
  const desks = useDesks().data ?? []
  const myId = me.person!.id
  /* a rep can only point at their own desk; whoever runs the floor at any of them */
  const choices = desks.filter(d => me.can.full || d.agent_id === myId)
  const mine = desks.find(d => d.agent_id === myId)
  const [desk, setDesk] = useState(mine?.id ?? (me.can.full ? choices[0]?.id ?? '' : ''))
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [pri, setPri] = useState<'normal' | 'high'>('normal')
  const [busy, setBusy] = useState(false)
  const name = (id: string) => me.everyone.find(p => p.id === id)?.name

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!subject.trim()) return
    setBusy(true)
    try {
      await onSent({ created_by: myId, desk_id: desk || null, subject: subject.trim(), body: body.trim(), priority: pri })
      onDone()
    } catch (err) { toast((err as Error).message) } finally { setBusy(false) }
  }
  return (
    <form className="anncompose" onSubmit={submit}>
      <label className="tpick"><span>About</span>
        <select value={desk} onChange={e => setDesk(e.target.value)}>
          {choices.map(d => <option key={d.id} value={d.id}>{d.name}{d.agent_id ? ` - ${name(d.agent_id)}` : ''}</option>)}
          <option value="">Something else</option>
        </select>
      </label>
      <input type="text" placeholder="What is wrong?" maxLength={120} value={subject} onChange={e => setSubject(e.target.value)} autoFocus required />
      <textarea rows={3} placeholder="Anything that helps whoever picks this up" value={body} onChange={e => setBody(e.target.value)} />
      <div className="annrow">
        <label className="tpick"><span>Urgency</span>
          <select value={pri} onChange={e => setPri(e.target.value as 'normal' | 'high')}>
            <option value="normal">Normal</option>
            <option value="high">Blocking my work</option>
          </select>
        </label>
        <span style={{ flex: 1 }} />
        <button className="btn ghost" type="button" onClick={onDone}>Cancel</button>
        <button className="btn" type="submit" disabled={busy}>Send</button>
      </div>
    </form>
  )
}
