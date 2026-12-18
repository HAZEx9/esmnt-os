// Quasar · designed and built by Haze
import { Suspense, lazy, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useMe } from '../lib/auth'
import { useClock, useTimeCtx } from '../data/time'
import { dayCalc, shiftOf, shiftState, suspendedOn } from '../domain/time'
import { longDate, todayYmd } from '../domain/dates'
import { BrandMark } from '../components/Brand'
import { BreakButtons, ClockButton, ClockOutButton, Flash, activeEntry } from './ops/TimeBits'
import { BREAK_ALLOWANCE } from '../domain/constants'
import { dur } from '../domain/dates'
import { Icon } from '../components/Icon'
import { Protected } from '../components/Protected'
import { unreadBy, useHandles, useMessages, useMyChannels, useReads, useRequests } from '../data/comms'
import '../styles/ops.css'
import '../styles/phone.css'

/* On a phone, Quasar is the time clock and Communication: clock in and out with your breaks,
   the chats, requests and announcements. The floor and every other page are on a computer.
   Conversations on the phone are protected (see Protected). */
/* loaded when first opened, so the clock comes up fast */
const Global = lazy(async () => ({ default: (await import('./comms/Chat')).Global }))
const Chat = lazy(async () => ({ default: (await import('./comms/Chat')).Chat }))
const Requests = lazy(async () => ({ default: (await import('./comms/Requests')).Requests }))
const Announcements = lazy(async () => ({ default: (await import('./ops/Announcements')).Announcements }))

const TABS = [
  { id: 'clock', path: '/', name: 'Clock', icon: 'clock' },
  { id: 'global', path: '/comms/global', name: 'Global', icon: 'globe' },
  { id: 'chat', path: '/comms/chat', name: 'Chat', icon: 'chat' },
  { id: 'requests', path: '/comms/requests', name: 'Requests', icon: 'inbox' },
  { id: 'news', path: '/ops/announcements', name: 'News', icon: 'horn' },
] as const

export function PhoneClock() {
  const me = useMe()
  const { pathname } = useLocation()
  const nav = useNavigate()
  const tab = TABS.find(t => t.path !== '/' && pathname.startsWith(t.path))?.id ?? 'clock'
  const msgs = useMessages().data ?? [], reads = useReads().data ?? [], reqs = useRequests().data ?? []
  const handles = useHandles()
  const mine = useMyChannels()
  const myId = me.person?.id ?? ''
  const badge: Record<string, number> = {
    global: unreadBy(msgs, reads, myId, k => k === 'global').get('global') ?? 0,
    chat: [...unreadBy(msgs, reads, myId, k => k !== 'global' && mine(k)).values()].reduce((a, b) => a + b, 0),
    requests: reqs.filter(r => r.status === 'open' && r.created_by !== myId && handles(r.dept)).length,
  }
  return (
    <div className="phone tabbed">
      <header className="phead1">
        <BrandMark play="live" /><b>{tab === 'clock' ? 'ESMNT OS' : TABS.find(t => t.id === tab)!.name}</b>
        <button className="plink" onClick={() => me.signOut()}>Sign out</button>
      </header>
      <div className={`pbody t-${tab}`}>
        <Suspense fallback={<main className="pmain"><div className="sk sk-card" style={{ height: 200, width: '100%' }} /></main>}>
        {tab === 'clock' ? <ClockTab />
          : tab === 'global' ? <Global phone />
          : tab === 'chat' ? <Chat phone />
          : tab === 'requests' ? <Requests phone />
          : <Protected on className="fill scroll"><div className="pcomms"><Announcements /></div></Protected>}
        </Suspense>
      </div>
      <nav className="ptabs" aria-label="Phone menu">
        {TABS.map(t => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} aria-current={tab === t.id ? 'page' : undefined} onClick={() => nav(t.path)}>
            <Icon name={t.icon} /><span>{t.name}</span>{badge[t.id] ? <i className="navcount">{badge[t.id]}</i> : null}
          </button>
        ))}
      </nav>
    </div>
  )
}

function ClockTab() {
  const me = useMe()
  const { ctx } = useTimeCtx()
  const clock = useClock()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t) }, [])

  const pid = me.person?.id
  if (!ctx || !pid) return <main className="pmain"><div className="sk sk-card" style={{ height: 260 }} /></main>

  const { d, e } = activeEntry(ctx, pid)
  const c = dayCalc(ctx, pid, d)
  const st = shiftState(ctx, pid, d, c, e)
  const sh = shiftOf(ctx, pid)
  const onShift = !!c.clock_in && !c.clock_out
  const why = c.leave ? 'You are on leave today.' : suspendedOn(ctx, pid, d) ? 'You are suspended today.' : ''


  return (
      <main className="pmain">
        <p className="phello">Hi {me.person?.name.split(' ')[0]}</p>
        <p className="pdate">{longDate(todayYmd(now))}</p>
        <div className="pnow" aria-label="Time now">{now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</div>

        <section className={`pcard ${onShift ? 'on' : ''}`} aria-live="polite">
          <span className={`pstate ${st.cls}`}>{st.state}</span>
          <small className="pshift">{sh.name} · {sh.start_time}–{sh.end_time}</small>
          <div className="ptimes">
            <div><span>In</span><b>{c.clock_in || '–'}</b></div>
            <div><span>Out</span><b>{c.clock_out || '–'}</b></div>
            <div><span>Break</span><b className={c.overBreak ? 'bad' : undefined}>{c.taken === null ? '–' : `${c.taken} / ${BREAK_ALLOWANCE}m`}</b></div>
            <div><span>Worked</span><b>{dur(c.worked)}</b></div>
          </div>
        </section>

        {/* breaks: the same buttons and rules as on a computer */}
        {onShift && !why && (
          <section className="pbreaks" aria-label="Breaks">
            <h2>Breaks</h2>
            <BreakButtons ctx={ctx} pid={pid} e={e} />
          </section>
        )}

        {why ? <p className="pwhy">{why}</p>
          : !c.clock_in ? <ClockButton slot="phone" className="pbig" action={() => clock.clockIn(ctx)} confirm="Confirm clock in?" done="Clocked in">Clock in</ClockButton>
          : onShift ? <ClockOutButton slot="phone" className="pbig out" action={() => clock.clockOut(ctx)}
              summary={`In at ${c.clock_in}, ${dur(c.worked)} worked so far${c.taken ? `, ${c.taken}m of breaks` : ''}.`}>Clock out</ClockOutButton>
          : <><Flash slot="phone" className="pbig done" /><p className="pwhy">You clocked out at {c.clock_out}. See you next shift.</p></>}

      </main>
  )
}

/* Why this login cannot use Quasar here. */
export function Blocked({ kind }: { kind: 'suspended' | 'phone-only' | 'computer-only' }) {
  const me = useMe()
  const text = {
    suspended: ['Your account is suspended', me.profile?.suspended_reason || 'Speak to your supervisor or HR to have it restored.'],
    'phone-only': ['Use your phone', 'Your account is set up for Quasar on a phone only. Open it on your phone to clock in and out.'],
    'computer-only': ['Use a computer', 'Your account is set up for Quasar on a computer only. Sign in on a desktop or laptop.'],
  }[kind]
  return (
    <div className="phone blocked">
      <main className="pmain">
        <BrandMark play="intro" />
        <h1>{text[0]}</h1>
        <p>{text[1]}</p>
        <button className="btn ghost" onClick={() => me.signOut()}>Sign out</button>
      </main>
    </div>
  )
}
