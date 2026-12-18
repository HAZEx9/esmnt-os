// Quasar · designed and built by Haze
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useMe } from '../../lib/auth'
import { useAllRecords, useFollowUps, useSales, type FollowUp } from '../../data/pipeline'
import { MONTHNAME, pad2, ymd } from '../../domain/dates'
import { toast } from '../../components/Toast'
import { PageSkeleton } from '../../components/Skeleton'
import '../../styles/sales.css'

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const KIND = { call: 'Call', meeting: 'Meeting', task: 'Task' } as const

/* Sales › Follow-ups: what is due, on a month calendar, with the chosen day's list beside it
   and anything overdue on top. Mine by default; whoever runs the floor can see everyone's. */
export function FollowUps() {
  const me = useMe()
  const nav = useNavigate()
  const fu = useFollowUps()
  const recs = useAllRecords()
  const sales = useSales()
  const [whose, setWhose] = useState<'mine' | 'all'>('mine')
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const [picked, setPicked] = useState(() => ymd(new Date()))
  if (!fu.data || !recs.data) return <PageSkeleton />

  const myId = me.person?.id
  const list = fu.data.filter(f => !f.done && (whose === 'all' || f.assignee === myId))
  const byDay = new Map<string, FollowUp[]>()
  for (const f of list) { const k = ymd(new Date(f.due_at)); byDay.set(k, [...(byDay.get(k) ?? []), f]) }
  const now = new Date()
  const overdue = list.filter(f => new Date(f.due_at) < now && ymd(new Date(f.due_at)) < ymd(now))
  const today = ymd(now)

  /* the month grid, Monday first */
  const first = new Date(month), lead = (first.getDay() + 6) % 7
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${first.getFullYear()}-${pad2(first.getMonth() + 1)}-${pad2(i + 1)}`)]
  while (cells.length % 7) cells.push(null)

  const record = (id: string) => recs.data!.find(r => r.id === id)
  const openRecord = (f: FollowUp) => { const r = record(f.record_id); if (r) nav(`/sales/pipeline?p=${r.pipeline_id}&open=${r.id}`) }
  const done = (f: FollowUp) => sales.setFollowUpDone(f, true).then(() => toast('Marked done')).catch(e => toast(e.message))
  const who = (id: string | null) => me.everyone.find(p => p.id === id)?.name ?? 'Nobody'
  const item = (f: FollowUp) => {
    const r = record(f.record_id), late = new Date(f.due_at) < now
    return (
      <li key={f.id} className={`fuitem${late ? ' late' : ''}`}>
        <input type="checkbox" aria-label={`Mark ${KIND[f.kind].toLowerCase()} with ${r?.name ?? 'record'} done`} checked={false} onChange={() => done(f)} />
        <button className="fumain" onClick={() => openRecord(f)}>
          <b>{new Date(f.due_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · {KIND[f.kind]} · {r?.name ?? 'A record'}</b>
          <small>{r?.company ? `${r.company} · ` : ''}{f.note || 'No note'}{whose === 'all' ? ` · ${who(f.assignee)}` : ''}</small>
        </button>
      </li>
    )
  }
  const dayList = (byDay.get(picked) ?? []).sort((a, b) => a.due_at.localeCompare(b.due_at))

  return (
    <div className="page wide followups">
      <header className="page-head">
        <div>
          <h1>Follow-ups</h1>
          <p>Calls, meetings and tasks booked on your records.</p>
        </div>
        {me.can.full && (
          <div className="seg2" role="group" aria-label="Whose">
            <button className={whose === 'mine' ? 'on' : ''} aria-pressed={whose === 'mine'} onClick={() => setWhose('mine')}>Mine</button>
            <button className={whose === 'all' ? 'on' : ''} aria-pressed={whose === 'all'} onClick={() => setWhose('all')}>Everyone's</button>
          </div>
        )}
      </header>

      {overdue.length > 0 && (
        <section className="overduebox" aria-label="Overdue">
          <h2>{overdue.length} overdue</h2>
          <ul className="fulist">{overdue.sort((a, b) => a.due_at.localeCompare(b.due_at)).map(item)}</ul>
        </section>
      )}

      <div className="fugrid">
        <section className="cal card" aria-label="Calendar">
          <div className="calhead">
            <button className="iconbtn" aria-label="Previous month" onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))}>‹</button>
            <h2>{MONTHNAME[month.getMonth()]} {month.getFullYear()}</h2>
            <button className="iconbtn" aria-label="Next month" onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))}>›</button>
            <button className="satbtn" onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); setPicked(today) }}>Today</button>
          </div>
          <div className="calgrid" role="grid">
            {WEEK.map(w => <span key={w} className="calwd" role="columnheader">{w}</span>)}
            {cells.map((c, i) => {
              if (!c) return <span key={i} className="calcell empty" />
              const n = byDay.get(c)?.length ?? 0
              const late = c < today && n > 0
              return (
                <button key={c} role="gridcell" className={`calcell${c === picked ? ' on' : ''}${c === today ? ' today' : ''}${late ? ' late' : ''}`}
                  aria-label={`${c}, ${n} due`} onClick={() => setPicked(c)}>
                  <span>{Number(c.slice(8))}</span>{n > 0 && <b>{n}</b>}
                </button>
              )
            })}
          </div>
        </section>

        <section className="agenda card" aria-label="Day">
          <h2>{picked === today ? 'Today' : new Date(picked).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
          {dayList.length ? <ul className="fulist">{dayList.map(item)}</ul> : <p className="bempty">Nothing due{whose === 'mine' ? ' for you' : ''} this day.</p>}
        </section>
      </div>
    </div>
  )
}
