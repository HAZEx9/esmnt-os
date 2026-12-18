// Quasar · designed and built by Haze
import { useMemo, useState, type FormEvent } from 'react'
import { useMe } from '../../lib/auth'
import { useTimeCtx } from '../../data/time'
import { useDeals, usePostDeal } from '../../data/sales'
import { DAY_CAP, DEAL_TYPES, type DealType } from '../../domain/constants'
import { bestStreak, dealTitle, dealsInMonth, dealsOn, reps, streakOf, type Deal } from '../../domain/sales'
import { periodOf, todayYmd, whenText } from '../../domain/dates'
import { badgeFor } from '../../domain/badges'
import { Badge } from '../../components/Badge'
import { celebrate, ding, isMuted, setMuted } from '../../components/Celebrate'
import { toast } from '../../components/Toast'
import '../../styles/ops.css'
import { PageSkeleton } from '../../components/Skeleton'

/* Operations › Plus: a rep logs a close, +1 through +10 through the day. Supervisors and
   payroll watch; reps post. */
export function Plus() {
  const me = useMe()
  const { ctx } = useTimeCtx()
  const dealsQ = useDeals()
  const [muted, setMute] = useState(isMuted())
  const [form, setForm] = useState<number | null>(null)
  if (!ctx || !dealsQ.data || !me.person) return <PageSkeleton />

  const deals = dealsQ.data
  const pid = me.person.id
  const today = todayYmd(ctx.now), period = periodOf(today)
  const isRep = !me.can.supervise && !me.can.filePay
  const mine = dealsOn(deals, pid, today), st = streakOf(ctx, deals, pid), best = bestStreak(ctx, deals, pid)
  const name = (id: string) => me.everyone.find(p => p.id === id)?.name ?? id

  const board = reps(me.people)
    .map(p => ({ p, n: dealsOn(deals, p.id, today), m: dealsInMonth(deals, p.id, period), s: streakOf(ctx, deals, p.id) }))
    .sort((a, b) => b.n - a.n || b.m - a.m)

  return (
    <div className="page wide">
      <div className="tbar">
        <div className="tdayhead"><b>{isRep ? 'Log a closed deal' : 'Closed today'}</b>
          <small>{isRep ? 'A plus is a deal you have closed - not a lead or a maybe. You will need the deal id.' : 'Deals the reps have closed. Supervisors watch; reps post.'}</small></div>
        <div className="tchips">
          <span className="chip good">Closed today <b>{mine}</b></span>
          <span className="chip">This month <b>{dealsInMonth(deals, pid, period)}</b></span>
          <span className={`chip${st > 1 ? ' warn' : ''}`}>Streak <b>{st > 1 ? `🔥 ${st} days` : `${st} day`}</b></span>
          <span className="chip">Best <b>{best}</b></span>
        </div>
        <button className="btn ghost" aria-pressed={muted} onClick={() => { setMuted(!muted); setMute(!muted); if (muted) ding(3) }}>
          {muted ? '🔇 Sound off' : '🔊 Sound on'}
        </button>
      </div>

      {isRep && (
        <div className="mcpost">
          <div className="mcbtns">
            {Array.from({ length: DAY_CAP }, (_, i) => i + 1).map(k => {
              const state = k <= mine ? 'done' : k === mine + 1 ? '' : 'locked'
              return <button key={k} className={`pbtn ${state}`} disabled={state !== ''} onClick={() => setForm(k)}>+{k}</button>
            })}
          </div>
          {form && <PostForm n={form} deals={deals} onDone={() => setForm(null)} streakAfter={(d: Deal[]) => streakOf(ctx, d, pid)} />}
        </div>
      )}

      <div className="mcgrid">
        <div className="mcboard">
          <h3>Closed today</h3>
          {board.length ? board.map((r, i) => (
            <div key={r.p.id} className={`lrow${r.p.id === pid ? ' me' : ''}`}>
              <span className="rank">{r.n ? i + 1 : '-'}</span>
              <span className="badge2"><Badge p={r.p} id={r.p.id} /></span>
              <span className="nm">{r.p.name}<small>{r.m} this month{r.s > 1 && <> · <span className="flame">🔥 {r.s}</span></>}</small></span>
              <span className="cnt">{r.n}</span>
            </div>
          )) : <p className="tnote">No reps yet.</p>}
        </div>
        <div className="mcfeed">
          <h3>Latest closes</h3>
          {deals.length ? deals.slice(0, 12).map(d => (
            <div key={d.id} className="frow">
              <span className={`dtype t-${d.type}`}>{d.type}</span>{' '}
              <b>+{d.nth}</b> {name(d.person_id)} · {dealTitle(d)}
              {d.fished_from && <span className="fishfrom"> fished from {name(d.fished_from)}</span>}
              {d.tags.length > 0 && <span className="withwho"> with {d.tags.map(name).join(', ')}</span>}
              <small><span className="cid">Client {d.client}</span> · {d.deal_ref}{d.note ? ` · ${d.note}` : ''} · {whenText(d.created_at, ctx.now)}</small>
              {d.gif && <img className="thumb" alt="" src={d.gif} />}
            </div>
          )) : <p className="tnote">Nothing closed yet today.</p>}
        </div>
      </div>
    </div>
  )
}

const looksLikeImage = (u: string) => /^https?:\/\/[^\s]+$/i.test(u) || /^data:image\//i.test(u)

function PostForm({ n, deals, onDone, streakAfter }: { n: number; deals: Deal[]; onDone: () => void; streakAfter: (d: Deal[]) => number }) {
  const me = useMe()
  const post = usePostDeal()
  const pid = me.person!.id
  const [f, setF] = useState({ ref: '', client: '', title: '', type: 'IB' as DealType, fished: '', note: '', gif: '' })
  const [tags, setTags] = useState<string[]>([])
  const [gifBad, setGifBad] = useState(false)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(s => ({ ...s, [k]: e.target.value }))
  const others = reps(me.people).filter(p => p.id !== pid)                 // a lead is fished from another rep
  const left = me.people.filter(p => p.id !== pid && !tags.includes(p.id))   // anyone can have helped
  const recentGifs = useMemo(() => {
    const seen = new Set<string>(), out: Deal[] = []
    for (const d of deals) if (d.gif && !seen.has(d.gif) && out.length < 6) { seen.add(d.gif); out.push(d) }
    return out
  }, [deals])

  async function submit(e: FormEvent) {
    e.preventDefault()
    const ref = f.ref.trim(), client = f.client.trim()
    if (!ref) { toast('The deal needs its id.'); return }
    const seen = deals.find(d => d.deal_ref === ref)
    if (seen) { toast(`Deal ${ref} is already logged ${seen.person_id === pid ? 'by you' : `by ${me.everyone.find(p => p.id === seen.person_id)?.name ?? 'someone'}`} on ${seen.day}.`); return }
    const today = todayYmd(), nth = dealsOn(deals, pid, today) + 1
    if (nth > DAY_CAP) { toast(`That is ${DAY_CAP} for the day already.`); return }
    if (!client) { toast('The close needs the client id too.'); return }
    if (f.type === 'Fish' && !f.fished) { toast('A fish has to say whose lead it was. Pick the agent you fished it from.'); return }
    setBusy(true)
    try {
      const nd = { day: today, nth, deal_ref: ref, client, title: f.title.trim(), type: f.type, fished_from: f.type === 'Fish' ? f.fished : null, note: f.note.trim(), tags, gif: f.gif.trim() }
      await post(pid, me.person!.name, nd)
      const after = [{ ...nd, id: 'new', person_id: pid, created_at: new Date().toISOString() } as Deal, ...deals]
      const st = streakAfter(after), title = nd.title
      const withWho = tags.map(t => me.everyone.find(p => p.id === t)?.name ?? t)
      celebrate({
        n: nth, gif: nd.gif || undefined, badge: badgeFor(pid, me.person!.badge),
        who: me.person!.name + (withWho.length ? ` with ${withWho.join(', ')}` : ''),
        line: (title ? `${title} - ` : '') + (st > 1 ? `${st} days running, ${nth} today` : `${nth} today`),
      })
      onDone()
    } catch (err) { toast((err as Error).message) } finally { setBusy(false) }
  }

  return (
    <form className="mcform" onSubmit={submit}>
      <div className="mchead"><b>Closed deal {n} of the day</b><button className="close" type="button" aria-label="Cancel" onClick={onDone}>✕</button></div>
      <div className="mcbody">
        <div className="mccol">
          <div className="mcpair">
            <label className="tpick"><span>Deal id</span><input autoFocus value={f.ref} onChange={set('ref')} placeholder="e.g. DL-4471" maxLength={40} /></label>
            <label className="tpick"><span>Client id</span><input value={f.client} onChange={set('client')} placeholder="e.g. CL-882" maxLength={40} /></label>
          </div>
          <label className="tpick"><span>Title</span><input value={f.title} onChange={set('title')} placeholder="Give the close a name" maxLength={80} /></label>
          <div className="mcpair">
            <label className="tpick"><span>Type</span><select value={f.type} onChange={set('type')}>{DEAL_TYPES.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
            {f.type === 'Fish' && (
              <label className="tpick"><span>Fished from</span>
                <select value={f.fished} onChange={set('fished')}><option value="">Who did you fish it from?</option>{others.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            )}
          </div>
          <label className="tpick"><span>Anything worth remembering</span><input value={f.note} onChange={set('note')} placeholder="Optional" maxLength={160} /></label>
          <label className="tpick"><span>Anyone who helped</span>
            <select value="" disabled={!left.length} onChange={e => e.target.value && setTags(t => [...t, e.target.value])}>
              <option value="">{left.length ? 'Add someone…' : 'Nobody else to add'}</option>
              {left.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></label>
          <div className="tagpicks">
            {tags.map(id => {
              const p = me.everyone.find(x => x.id === id)
              return <span key={id} className="tagpick"><i><Badge p={p} id={id} /></i>{p?.name ?? id}<b role="button" aria-label="Remove" onClick={() => setTags(t => t.filter(x => x !== id))}>&times;</b></span>
            })}
          </div>
        </div>
        <div className="mccol">
          <label className="tpick"><span>GIF or image link</span>
            <span className="gifrow">
              <input type="url" value={f.gif} onChange={e => { setGifBad(false); set('gif')(e) }} placeholder="Paste a link (optional)" maxLength={400} />
              {f.gif && <button className="btn ghost" type="button" onClick={() => setF(s => ({ ...s, gif: '' }))}>Clear</button>}
            </span></label>
          {recentGifs.length > 0 && (
            <div className="gifpicks"><span style={{ fontSize: 'var(--fs-xs)', color: 'var(--mute)', alignSelf: 'center' }}>Used before:</span>
              {recentGifs.map(d => <button key={d.id} type="button" onClick={() => { setGifBad(false); setF(s => ({ ...s, gif: d.gif })) }}>{dealTitle(d).slice(0, 22)}</button>)}</div>
          )}
          {f.gif.trim() && (
            <div className="gifprev">
              {!looksLikeImage(f.gif.trim()) ? <span className="bad">That does not look like a link.</span>
                : gifBad ? <span className="bad">That link would not load. It will still be saved.</span>
                : <img alt="" src={f.gif.trim()} onError={() => setGifBad(true)} />}
            </div>
          )}
        </div>
      </div>
      <div className="mcfoot">
        <p className="tnote" style={{ margin: 0 }}>A plus records a <b>closed</b> deal. It counts towards the month, and towards commission once payroll files it.</p>
        <button className="btn" type="submit" disabled={busy}>Log it</button>
      </div>
    </form>
  )
}
