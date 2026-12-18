// Quasar · designed and built by Haze
import { useState, type FormEvent } from 'react'
import { Avatar } from '../../components/Avatar'
import { useSearchParams } from 'react-router'
import { useMe } from '../../lib/auth'
import { useHandles, useReplies, useRequestDesk, useRequests, type Request } from '../../data/comms'
import { DEPTS, REQ_STATES, type Dept } from '../../domain/comms'
import { whenText } from '../../domain/dates'
import { Protected } from '../../components/Protected'
import { toast } from '../../components/Toast'
import { ListSkeleton } from '../../components/Skeleton'
import '../../styles/recruit.css'
import '../../styles/sales.css'
import '../../styles/comms.css'

const deptName = (d: Dept) => DEPTS.find(x => x.id === d)?.name ?? d

/* Communication › Requests. Anyone can ask management, IT, HR, payroll or operations for
   something and follow it to done, with a conversation on each one. Whoever answers that
   department sees them in To handle. */
export function Requests({ phone = false }: { phone?: boolean }) {
  const me = useMe()
  const q = useRequests()
  const handles = useHandles()
  const [params, setParams] = useSearchParams()
  const myId = me.person?.id ?? ''
  const handlerOf = DEPTS.filter(d => handles(d.id)).map(d => d.id as Dept)
  const [tab, setTab] = useState<'mine' | 'handle'>(() => (handlerOf.length && !phone ? 'handle' : 'mine'))
  const [composing, setComposing] = useState(false)
  const [filter, setFilter] = useState<'open' | 'all'>('open')
  const openId = params.get('open')
  const go = (id: string | null) => { const n = new URLSearchParams(params); if (id) n.set('open', id); else n.delete('open'); setParams(n, { replace: !id }) }

  const all = q.data ?? []
  const mine = all.filter(r => r.created_by === myId)
  const toHandle = all.filter(r => r.created_by !== myId && handlerOf.includes(r.dept))
  const list = (tab === 'mine' ? mine : toHandle).filter(r => filter === 'all' || r.status !== 'done')
  const waiting = toHandle.filter(r => r.status === 'open').length
  const opened = all.find(r => r.id === openId)

  const content = opened ? <RequestPage r={opened} onBack={() => go(null)} /> : (
    <div className={phone ? 'pcomms' : 'page wide reqpage'}>
      <header className="page-head">
        <div><h1>Requests</h1><p>Ask management, IT, HR, payroll or operations, and follow it to done.</p></div>
        <button className="btn" onClick={() => setComposing(c => !c)}>New request</button>
      </header>
      {composing && <NewRequest onDone={id => { setComposing(false); setTab('mine'); if (id) go(id) }} />}

      <div className="reqtools">
        {handlerOf.length > 0 && (
          <div className="segtabs" role="tablist" aria-label="Whose">
            <button role="tab" aria-selected={tab === 'handle'} className={tab === 'handle' ? 'on' : ''} onClick={() => setTab('handle')}>To handle {waiting > 0 && <i className="navcount">{waiting}</i>}</button>
            <button role="tab" aria-selected={tab === 'mine'} className={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>My requests <span className="segn">{mine.length}</span></button>
          </div>
        )}
        <div className="seg2" role="group" aria-label="Show">
          <button className={filter === 'open' ? 'on' : ''} aria-pressed={filter === 'open'} onClick={() => setFilter('open')}>Open</button>
          <button className={filter === 'all' ? 'on' : ''} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>Everything</button>
        </div>
      </div>

      {q.isLoading ? <ListSkeleton rows={4} /> : list.length ? (
        <ul className="reqlist tlist">
          {list.map(r => (
            <li key={r.id}>
              <button className={`reqrow${r.priority === 'high' && r.status !== 'done' ? ' urgent' : ''}`} onClick={() => go(r.id)}>
                <span className={`rstate s-${r.status}`}>{REQ_STATES[r.status]}</span>
                <span className="reqmain">
                  <b>{r.subject}</b>
                  <small>{deptName(r.dept)}{tab === 'handle' ? ` · from ${me.everyone.find(p => p.id === r.created_by)?.name ?? 'someone'}` : ''}
                    {r.assignee ? ` · with ${me.everyone.find(p => p.id === r.assignee)?.name.split(' ')[0]}` : ''}{r.priority === 'high' ? ' · urgent' : ''}</small>
                </span>
                <time>{whenText(r.updated_at)}</time>
              </button>
            </li>
          ))}
        </ul>
      ) : <div className="clempty">{tab === 'mine' ? (filter === 'open' ? 'Nothing open. Need something? Use New request.' : 'You have not asked for anything yet.') : 'Nothing waiting on you.'}</div>}
    </div>
  )
  return phone ? <Protected on className="fill scroll">{content}</Protected> : content
}

function NewRequest({ onDone }: { onDone: (id?: string) => void }) {
  const desk = useRequestDesk()
  const [dept, setDept] = useState<Dept | null>(null)
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [pri, setPri] = useState<'normal' | 'high'>('normal')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!dept || !subject.trim()) return
    setBusy(true)
    try { const id = await desk.raise({ dept, subject: subject.trim(), body: body.trim(), priority: pri }); toast(`Sent to ${deptName(dept)}`); onDone(id) }
    catch (err) { toast((err as Error).message) } finally { setBusy(false) }
  }
  return (
    <form className="card reqform" onSubmit={submit}>
      <h2>Who is it for?</h2>
      <div className="deptpick" role="radiogroup" aria-label="Department">
        {DEPTS.map(d => (
          <button key={d.id} type="button" role="radio" aria-checked={dept === d.id} className={`dept d-${d.id}${dept === d.id ? ' on' : ''}`} onClick={() => setDept(d.id)}>
            <b>{d.name}</b><small>{d.hint}</small>
          </button>
        ))}
      </div>
      {dept && (
        <div className="reqfields">
          <label className="field"><span>What do you need?</span><input value={subject} onChange={e => setSubject(e.target.value)} maxLength={140} required autoFocus placeholder="One line" /></label>
          <label className="field"><span>Details</span><textarea rows={3} value={body} onChange={e => setBody(e.target.value)} placeholder="Anything that helps them sort it" /></label>
          <label className="perm compact"><input type="checkbox" checked={pri === 'high'} onChange={e => setPri(e.target.checked ? 'high' : 'normal')} /><span><b>Urgent</b><small>It stops you working</small></span></label>
        </div>
      )}
      <div className="rolefoot">
        <button className="btn" type="submit" disabled={!dept || !subject.trim() || busy}>Send{dept ? ` to ${deptName(dept)}` : ''}</button>
        <button className="btn ghost" type="button" onClick={() => onDone()}>Cancel</button>
      </div>
    </form>
  )
}

/* ------------------------------------------------------------------ one request, as its own page */
function RequestPage({ r, onBack }: { r: Request; onBack: () => void }) {
  const me = useMe()
  const handles = useHandles()
  const desk = useRequestDesk()
  const replies = useReplies(r.id)
  const [text, setText] = useState('')
  const myId = me.person?.id ?? ''
  const canHandle = handles(r.dept)
  const mine = r.created_by === myId
  const name = (id: string | null) => me.everyone.find(p => p.id === id)?.name ?? 'Someone'
  const oops = (e: Error) => toast(e.message)
  const send = () => { const b = text.trim(); if (!b) return; setText(''); desk.reply(r, b).catch(oops) }

  return (
    <div className="page reqone">
      <button className="backlink" onClick={onBack}>← Requests</button>
      <header className="reqhead">
        <span className={`rstate s-${r.status}`}>{REQ_STATES[r.status]}</span>
        <h1>{r.subject}</h1>
        <p>{deptName(r.dept)} · from {name(r.created_by)} · {whenText(r.created_at)}{r.priority === 'high' ? ' · urgent' : ''}</p>
      </header>

      <div className="reqbar">
        {canHandle && r.status === 'open' && <button className="btn" onClick={() => desk.move(r, 'working').catch(oops)}>Pick it up</button>}
        {(canHandle || mine) && r.status !== 'done' && <button className={`btn${r.status === 'working' ? '' : ' ghost'}`} onClick={() => desk.move(r, 'done').catch(oops)}>Mark done</button>}
        {(canHandle || mine) && r.status === 'done' && <button className="btn ghost" onClick={() => desk.move(r, 'open').catch(oops)}>Reopen</button>}
        {canHandle && (
          <select className="input" aria-label="Who has it" value={r.assignee ?? ''} onChange={e => desk.assign(r, e.target.value || null).catch(oops)}>
            <option value="">Nobody has it yet</option>{me.people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        {!canHandle && r.assignee && <span className="muted">With {name(r.assignee)}</span>}
        <span style={{ flex: 1 }} />
        {mine && r.status === 'open' && <button className="btn mini danger" onClick={() => desk.withdraw(r).then(onBack).catch(oops)}>Withdraw</button>}
      </div>

      <ol className="thread">
        <li className="tmsg first">
          <Avatar id={r.created_by} name={name(r.created_by)} size={32} />
          <div><b>{name(r.created_by)}</b><time>{whenText(r.created_at)}</time><p>{r.body || <span className="muted">No details given.</span>}</p></div>
        </li>
        {(replies.data ?? []).map(x => (
          <li key={x.id} className={`tmsg${x.author === r.created_by ? '' : ' staff'}`}>
            <Avatar id={x.author} name={name(x.author)} size={32} />
            <div><b>{name(x.author)}</b><time>{whenText(x.created_at)}</time><p>{x.body}</p></div>
          </li>
        ))}
      </ol>
      <div className="logbox replybox">
        <textarea className="input" rows={3} value={text} onChange={e => setText(e.target.value)} placeholder={mine ? 'Add something or answer a question' : `Reply to ${name(r.created_by).split(' ')[0]}`} />
        <div><button className="btn" disabled={!text.trim()} onClick={send}>Send reply</button></div>
      </div>
    </div>
  )
}
