// Quasar · designed and built by Haze
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { useSubscriptions, useSupport } from '../data/products'
import { mrr, usd0 } from '../domain/products'
import { useNavigate } from 'react-router'
import { useMe } from '../lib/auth'
import { useTimeCtx } from '../data/time'
import { useDeals } from '../data/sales'
import { useFollowUps } from '../data/pipeline'
import { useMarkRead, useNotes } from '../data/notices'
import { dayCalc, expectedDayMin, shiftOf, weekWorked, workedSoFar } from '../domain/time'
import { commissionFor, spinsEarned } from '../domain/sales'
import { dur, longDate, periodOf, todayYmd, whenText } from '../domain/dates'
import { usd } from '../domain/money'
import { GROUPS, allSections, visibleSections, type Group, type Section } from '../layout/nav'
import { DEFAULT_PINS, MAX_PINS, usePins } from '../data/homePins'
import { toast } from '../components/Toast'
import { useNavCounts } from '../layout/navCounts'
import { useSettings } from '../data/settings'
import { activeEntry } from './ops/TimeBits'
import { Icon } from '../components/Icon'
import '../styles/ops.css'
import '../styles/home.css'

const greeting = (h: number) => (h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening')

/* Home. Your day at a glance - your shift, hours, closes and what is waiting - with your
   latest notifications beside it, and every app you can open underneath. */
export function Home() {
  const me = useMe()
  const nav = useNavigate()
  const { ctx } = useTimeCtx()
  const deals = useDeals().data ?? []
  const fus = useFollowUps().data ?? []
  const notes = useNotes().data ?? []
  const markRead = useMarkRead()
  const counts = useNavCounts()
  const hidden = useSettings().data?.hidden_groups ?? []
  const pid = me.person?.id ?? ''
  const today = todayYmd()

  /* your day */
  const day = ctx && pid ? (() => {
    const { d } = activeEntry(ctx, pid)
    const c = dayCalc(ctx, pid, d)
    return { c, worked: c.clock_in ? workedSoFar(ctx, c) : null, sh: shiftOf(ctx, pid), week: weekWorked(ctx, pid, d), full: expectedDayMin(ctx, pid) }
  })() : null
  const mine = deals.filter(d => d.person_id === pid)
  const closesToday = mine.filter(d => d.day === today).length
  const closesMonth = mine.filter(d => periodOf(d.day) === periodOf(today)).length
  const endToday = new Date(); endToday.setHours(23, 59, 59, 999)
  const dueToday = fus.filter(f => !f.done && f.assignee === pid && new Date(f.due_at) <= endToday)
  const overdue = dueToday.filter(f => new Date(f.due_at) < new Date()).length
  const unreadChat = (counts['/comms/chat'] ?? 0) + (counts['/comms/global'] ?? 0)

  /* every app this login may open, by group */
  const extra = { spinsEarned: spinsEarned(deals, pid) }
  const groups = GROUPS.filter(g => g.id === 'admin' || !hidden.includes(g.id))
    .map(g => ({ g, sections: allSections(visibleSections(g, me, extra)).filter(s => !s.disabled?.(me)) })).filter(x => x.sections.length)
  const can = (path: string) => groups.some(x => x.sections.some(s => s.path === path))

  /* ESMNT OS: the products at a glance, for whoever may see them */
  const subs = useSubscriptions(me.can.billing).data ?? []
  const support = useSupport().data ?? []
  const openSupport = support.filter(t => t.status === 'open' || t.status === 'pending')
  const stats: { label: string; value: string; sub: string; path: string; tone?: string }[] = [
    ...(me.can.billing ? [{ label: 'Product MRR', value: usd0(mrr(subs)), sub: `${subs.filter(x => x.status === 'trial').length} on trial`, path: '/products/billing' }] : []),
    ...(me.can.products ? [{ label: 'Open support', value: String(openSupport.length), sub: `${openSupport.filter(t => t.priority === 'urgent').length} urgent`, path: '/products/support', tone: openSupport.some(t => t.priority === 'urgent') ? 'bad' : undefined }] : []),
    { label: 'Worked today', value: day?.worked != null ? dur(day.worked) : '–', sub: day?.c.clock_in ? `In at ${day.c.clock_in}${day.c.clock_out ? `, out at ${day.c.clock_out}` : ''}` : 'Not clocked in yet', path: '/ops/today' },
    { label: 'This week', value: day ? dur(day.week) : '–', sub: day ? `of about ${dur(day.full * 5)}` : '', path: '/hr/timesheet' },
    { label: 'Closes today', value: String(closesToday), sub: `${closesMonth} this month`, path: '/ops/plus' },
    { label: 'Commission', value: usd(commissionFor(closesMonth)), sub: 'this month so far', path: '/ops/commission' },
    { label: 'Follow-ups due', value: String(dueToday.length), sub: overdue ? `${overdue} overdue` : 'today', path: '/sales/followups', tone: overdue ? 'bad' : undefined },
    { label: 'Unread messages', value: String(unreadChat), sub: 'in Global and your chats', path: unreadChat && counts['/comms/global'] ? '/comms/global' : '/comms/chat' },
  ].filter(s => can(s.path))

  const unread = notes.filter(n => !n.read)
  const latest = [...unread, ...notes.filter(n => n.read)].slice(0, 6)

  return (
    <div className="page wide home">
      <header className="homehead">
        <div>
          <h1>{greeting(new Date().getHours())}, {me.person?.name.split(' ')[0] ?? 'there'}</h1>
          <p>{longDate(today)}{day ? ` · ${day.sh.name}, ${day.sh.start_time}–${day.sh.end_time}` : ''}</p>
        </div>
      </header>

      <div className="hometop">
        <section className="homestats" aria-label="Your day">
          {stats.map(s => (
            <button key={s.label} className={`hstat${s.tone ? ` ${s.tone}` : ''}`} onClick={() => nav(s.path)}>
              <span>{s.label}</span>
              <b className="numpop" key={s.value}>{s.value}</b>
              <small>{s.sub}</small>
            </button>
          ))}
        </section>

        <section className="card homenotes" aria-label="Notifications">
          <header>
            <h2><Icon name="bell" /> Notifications {unread.length > 0 && <i className="navcount">{unread.length}</i>}</h2>
            {unread.length > 0 && <button className="satbtn" onClick={() => markRead(unread.map(n => n.id))}>Mark all read</button>}
          </header>
          {latest.length ? (
            <ul>
              {latest.map(n => (
                <li key={n.id}>
                  <button className={`hnote${n.read ? ' read' : ''}`} onClick={() => { markRead([n.id]); if (n.goto?.startsWith('/')) nav(n.goto) }}>
                    <i className="dot" />
                    <span><b>{n.title}</b>{n.body && <small>{n.body}</small>}</span>
                    <time>{whenText(n.created_at)}</time>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="bempty">You are all caught up.</p>}
        </section>
      </div>

      <Apps groups={groups} counts={counts} />
    </div>
  )
}

/* ------------------------------------------------------------------ quick links and every app */
type App = Section & { group: Group }
function Apps({ groups, counts }: { groups: { g: Group; sections: Section[] }[]; counts: Record<string, number> }) {
  const nav = useNavigate()
  const { pins, save } = usePins()
  const [editing, setEditing] = useState(false)
  const [drag, setDrag] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const all: App[] = groups.flatMap(({ g, sections }) => sections.map(s => ({ ...s, group: g })))
  const byPath = new Map(all.map(a => [a.path, a]))
  /* your pins, or the defaults until you change them; pages you can no longer open drop out */
  const pinned = (pins ?? DEFAULT_PINS).filter(p => byPath.has(p))
  const isPinned = (p: string) => pinned.includes(p)
  const set = (next: string[]) => save(next).catch(e => toast((e as Error).message))
  const toggle = (p: string) => {
    if (isPinned(p)) return set(pinned.filter(x => x !== p))
    if (pinned.length >= MAX_PINS) return toast(`Up to ${MAX_PINS} quick links - unpin one first`)
    set([...pinned, p])
  }
  const move = (p: string, by: number) => {
    const i = pinned.indexOf(p), j = i + by
    if (j < 0 || j >= pinned.length) return
    const next = [...pinned]; [next[i], next[j]] = [next[j], next[i]]; set(next)
  }
  const dropOn = (e: DragEvent, target: string) => {
    e.preventDefault()
    if (!drag || drag === target) return
    const next = pinned.filter(x => x !== drag)
    next.splice(next.indexOf(target), 0, drag)
    set(next); setDrag(null)
  }

  return (
    <>
      <section className={`pins${editing ? ' editing' : ''}`} aria-label="Quick links">
        <header className="homesechead">
          <h2>Quick links</h2>
          {editing && pins && <button className="satbtn" onClick={() => set(DEFAULT_PINS.filter(p => byPath.has(p)))}>Reset to defaults</button>}
          <button className={`btn mini${editing ? '' : ' ghost'}`} onClick={() => { setEditing(e => !e); setPicking(false) }}>{editing ? 'Done' : 'Customise'}</button>
        </header>
        <div className="pingrid">
          {pinned.map((p, i) => {
            const a = byPath.get(p)!
            return (
              <div key={p} className={`pin g-${a.group.id}${drag === p ? ' dragging' : ''}`} draggable={editing}
                onDragStart={() => setDrag(p)} onDragEnd={() => setDrag(null)} onDragOver={e => editing && e.preventDefault()} onDrop={e => dropOn(e, p)}>
                <button className="pinmain" onClick={() => !editing && nav(p)} tabIndex={editing ? -1 : 0} aria-label={`Open ${a.name}`}>
                  <span className="appicon"><Icon name={a.icon} /></span>
                  <span className="pintext"><b>{a.name}</b><small>{a.group.name}</small></span>
                  {counts[p] ? <i className="navcount">{counts[p]}</i> : null}
                </button>
                {editing && (
                  <div className="pinctl">
                    <button className="iconbtn" aria-label={`Move ${a.name} left`} disabled={i === 0} onClick={() => move(p, -1)}>‹</button>
                    <button className="iconbtn" aria-label={`Move ${a.name} right`} disabled={i === pinned.length - 1} onClick={() => move(p, 1)}>›</button>
                    <button className="iconbtn unpin" aria-label={`Unpin ${a.name}`} onClick={() => toggle(p)}>✕</button>
                  </div>
                )}
              </div>
            )
          })}
          {editing && pinned.length < MAX_PINS && (
            <div className="pinaddwrap">
              <button className={`pin add pinadd${picking ? ' open' : ''}`} onClick={() => setPicking(o => !o)} aria-expanded={picking}>+ Add a quick link</button>
              {picking && <Picker groups={groups} isPinned={isPinned} onPick={p => toggle(p)} onClose={() => setPicking(false)} full={pinned.length >= MAX_PINS} />}
            </div>
          )}
          {!pinned.length && !editing && <button className="pin add" onClick={() => setEditing(true)}><span>Pin the apps you use most</span></button>}
        </div>
      </section>

    </>
  )
}

/* the app picker for quick links: a search, then each group's apps with their icons. It stays
   open, so you can add a few in one go; a tick shows what is already pinned. */
function Picker({ groups, isPinned, onPick, onClose, full }: {
  groups: { g: Group; sections: Section[] }[]; isPinned: (p: string) => boolean; onPick: (p: string) => void; onClose: () => void; full: boolean
}) {
  const [q, setQ] = useState('')
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const away = (e: PointerEvent) => { if (!box.current?.parentElement?.contains(e.target as Node)) onClose() }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) }
  }, [onClose])
  const needle = q.trim().toLowerCase()
  const shown = groups.map(({ g, sections }) => ({ g, sections: sections.filter(s => !needle || s.name.toLowerCase().includes(needle) || g.name.toLowerCase().includes(needle)) }))
    .filter(x => x.sections.length)
  return (
    <div className="picker" ref={box} role="dialog" aria-label="Add a quick link">
      <label className="pksearch"><Icon name="search" /><input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Find an app" aria-label="Find an app" /></label>
      <div className="pklist">
        {shown.map(({ g, sections }) => (
          <section key={g.id} className={`pkgroup g-${g.id}`}>
            <h4>{g.name}</h4>
            {sections.map(s => {
              const on = isPinned(s.path)
              return (
                <button key={s.path} className={`pkrow${on ? ' on' : ''}`} disabled={!on && full} onClick={() => onPick(s.path)} aria-pressed={on}>
                  <span className="pkicon"><Icon name={s.icon} /></span>
                  <span className="pkname">{s.name}</span>
                  <span className="pkstate">{on ? '✓ Pinned' : 'Add'}</span>
                </button>
              )
            })}
          </section>
        ))}
        {!shown.length && <p className="bempty">No app matches “{q.trim()}”.</p>}
      </div>
      {full && <p className="pkfull">That is 12 - unpin one to add another.</p>}
    </div>
  )
}
