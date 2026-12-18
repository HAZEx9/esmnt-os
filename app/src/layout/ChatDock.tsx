// Quasar · designed and built by Haze
import { lazy, Suspense, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { useLocation } from 'react-router'
import { Icon } from '../components/Icon'
import { Avatar } from '../components/Avatar'
import { PageSkeleton } from '../components/Skeleton'
import { useMe } from '../lib/auth'
import { unreadBy, useMessages, useReads } from '../data/comms'
import { kindOf, otherIn } from '../domain/comms'
import '../styles/dock.css'

const Chat = lazy(() => import('../pages/comms/Chat').then(m => ({ default: m.Chat })))
const ChannelView = lazy(() => import('../pages/comms/Chat').then(m => ({ default: m.ChannelView })))

/* Chats like LinkedIn's: the chat button at the bottom right opens a pop-up list (Global and
   your chats); picking one opens it in its own window along the bottom of the screen. Windows
   can be dragged bigger or smaller from their top-left corner, folded down to their title bar,
   or closed. Global is always blue, every other chat light yellow. They sit left of the
   Rebuttal Tree when it is open, so both can be used at once. Remembered on this device. */

interface Win { key: string; w: number; h: number; min: boolean }
interface DockState { list: boolean; wins: Win[] }
const KEY = 'quasar:chatwins2'   // 2: windows got wider, so older saved sizes start fresh
const SIZE = { w: 440, h: 540 }, BIG = { w: 640, h: 700 }, MIN = { w: 320, h: 300 }
const GAP = 12, LAUNCH = 352, FOLDED = 300   // room the Messaging bar takes at the right; a folded window's width

function load(): DockState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}')
    return { list: false, wins: Array.isArray(s.wins) ? s.wins.filter((x: Win) => typeof x?.key === 'string') : [] }
  } catch { return { list: false, wins: [] } }
}
const treeWidth = () => (document.querySelector('.treepanel') as HTMLElement | null)?.offsetWidth ?? 0
/** the screen width the windows can use, in the page's own (zoomed) pixels */
function room() {
  const zoom = parseFloat(getComputedStyle(document.documentElement).zoom || '1') || 1
  return innerWidth / zoom - treeWidth() - LAUNCH
}
/* keep the newest windows that fit; older ones close */
function fit(wins: Win[]) {
  const out: Win[] = []
  let used = 0
  for (const w of [...wins].reverse()) {
    const need = (w.min ? FOLDED : w.w) + GAP
    if (out.length && used + need > room()) break
    out.unshift(w); used += need
  }
  return out
}

export function ChatDock({ unread }: { unread: { global: number; chats: number } }) {
  const { pathname } = useLocation()
  const me = useMe()
  const myId = me.person?.id ?? ''
  const [s, setS] = useState(load)
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ wins: s.wins })) } catch { /* private mode */ } }, [s.wins])
  const msgs = useMessages().data ?? [], reads = useReads().data ?? []
  const perChat = unreadBy(msgs, reads, myId)

  const open = (key: string | null) => {
    if (!key) return
    setS(x => {
      const had = x.wins.find(w => w.key === key)
      const wins = had ? x.wins.map(w => (w.key === key ? { ...w, min: false } : w)) : [...x.wins, { key, ...SIZE, min: false }]
      return { list: false, wins: fit(wins) }
    })
  }
  const patch = (key: string, p: Partial<Win>) => setS(x => ({ ...x, wins: fit(x.wins.map(w => (w.key === key ? { ...w, ...p } : w))) }))
  const close = (key: string) => setS(x => ({ ...x, wins: x.wins.filter(w => w.key !== key) }))

  /* the screen got narrower or the Tree opened: close what no longer fits */
  useEffect(() => {
    const refit = () => setS(x => { const wins = fit(x.wins); return wins.length === x.wins.length ? x : { ...x, wins } })
    const later = () => requestAnimationFrame(() => requestAnimationFrame(refit))   // once the Tree has drawn
    addEventListener('resize', refit)
    addEventListener('quasar:sidepanel', later)
    return () => { removeEventListener('resize', refit); removeEventListener('quasar:sidepanel', later) }
  }, [])

  /* Esc closes the pop-up list; a press outside it too */
  const pop = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!s.list) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setS(x => ({ ...x, list: false })) }
    const down = (e: PointerEvent) => { if (!pop.current?.contains(e.target as Node) && !(e.target as Element).closest?.('.ask')) setS(x => ({ ...x, list: false })) }
    document.addEventListener('keydown', key)
    document.addEventListener('pointerdown', down)
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', down) }
  }, [s.list])

  /* the full Chat and Global pages are the same chats: no windows over them */
  if (pathname.startsWith('/comms/chat') || pathname.startsWith('/comms/global')) return null
  const total = unread.global + unread.chats
  const title = (key: string) => {
    const k = kindOf(key)
    if (k === 'global') return 'Global'
    if (k === 'dm') return me.everyone.find(p => p.id === otherIn(key, myId))?.name ?? 'Direct chat'
    if (k === 'team') { const lead = key.slice(5); return lead === myId ? 'My team' : `${me.everyone.find(p => p.id === lead)?.name.split(' ')[0] ?? 'A'}'s team` }
    return null   // a group: the window asks the chat for its name
  }

  const sub = (key: string) => {
    const k = kindOf(key)
    if (k === 'global') return `Everyone · ${me.people.length} people`
    if (k === 'dm') return me.everyone.find(p => p.id === otherIn(key, myId))?.title || 'Direct chat'
    if (k === 'team') return 'Team chat'
    return 'Group'
  }

  return (
    <div className="chatbar" aria-label="Chats">
      {/* the Messaging bar, like LinkedIn's: the list of chats opens up out of it */}
      <div className={`msgdock${s.list ? ' open' : ''}`} ref={pop}>
        <button className="msgbar" onClick={() => setS(x => ({ ...x, list: !x.list }))} aria-expanded={s.list} aria-controls="chatpop"
          aria-label={total ? `Messaging, ${total} unread` : 'Messaging'}>
          <span className="msgme"><Avatar id={me.person?.id} name={me.person?.name ?? ''} size={30} /><i className="online" /></span>
          <b>Messaging</b>
          {total > 0 && <i className="navcount numpop" key={total}>{total}</i>}
          <Icon name="up" className="ic msgchev" />
        </button>
        {s.list && (
          <div className="chatpop" id="chatpop" role="dialog" aria-label="Your chats">
            <Suspense fallback={<PageSkeleton />}><Chat dock withGlobal sel={null} onSel={open} /></Suspense>
          </div>
        )}
      </div>
      {[...s.wins].reverse().map(w => (   /* the newest sits next to the Messaging bar */
        <ChatWindow key={w.key} win={w} title={title(w.key)} sub={sub(w.key)} unread={perChat.get(w.key) ?? 0}
          onPatch={p => patch(w.key, p)} onClose={() => close(w.key)} />
      ))}
    </div>
  )
}

function ChatWindow({ win, title, sub, unread, onPatch, onClose }: {
  win: Win; title: string | null; sub: string; unread: number; onPatch: (p: Partial<Win>) => void; onClose: () => void
}) {
  const me = useMe()
  const kind = kindOf(win.key)
  const global = kind === 'global'
  const other = kind === 'dm' ? otherIn(win.key, me.person?.id ?? '') : undefined
  const [size, setSize] = useState({ w: win.w, h: win.h })
  useEffect(() => setSize({ w: win.w, h: win.h }), [win.w, win.h])
  const big = win.w >= BIG.w && win.h >= BIG.h
  const name = title ?? <GroupName chatKey={win.key} />

  /* drag the top-left corner: the window grows up and to the left, its bottom-right stays put */
  const drag = (e: RPointerEvent<HTMLSpanElement>) => {
    e.preventDefault()
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const zoom = parseFloat(getComputedStyle(document.documentElement).zoom || '1') || 1
    const x0 = e.clientX, y0 = e.clientY, w0 = size.w, h0 = size.h
    const maxW = Math.max(MIN.w, room() - 40), maxH = innerHeight / zoom - 80
    let next = { w: w0, h: h0 }
    const move = (ev: PointerEvent) => {
      next = { w: Math.round(Math.min(maxW, Math.max(MIN.w, w0 + (x0 - ev.clientX) / zoom))), h: Math.round(Math.min(maxH, Math.max(MIN.h, h0 + (y0 - ev.clientY) / zoom))) }
      setSize(next)
    }
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); onPatch(next) }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
  }

  return (
    <section className={`chatwin ${global ? 'k-global' : 'k-chat'}${win.min ? ' min' : ''}${win.min && unread ? ' ping' : ''}`}
      style={{ width: win.min ? FOLDED : size.w, height: win.min ? undefined : size.h }} aria-label={typeof name === 'string' ? name : 'Chat'}>
      {!win.min && <span className="winsize" onPointerDown={drag} title="Drag to resize" aria-hidden="true" />}
      <header className="winhead" onClick={() => onPatch({ min: !win.min })} title={win.min ? 'Open' : 'Fold down'}>
        {kind === 'dm'
          ? <span className="winav"><Avatar id={other} name={typeof name === 'string' ? name : ''} size={32} /></span>
          : <span className="winic"><Icon name={global ? 'globe' : kind === 'team' ? 'people' : 'chat'} /></span>}
        <span className="wintitle"><b>{name}</b>{!win.min && <small>{sub}</small>}</span>
        {unread > 0 && <i className="navcount">{unread}</i>}
        <span className="winbtns" onClick={e => e.stopPropagation()}>
          {!win.min && (
            <button onClick={() => onPatch(big ? SIZE : BIG)} title={big ? 'Smaller' : 'Bigger'} aria-label={big ? 'Make the window smaller' : 'Make the window bigger'}>
              <Icon name={big ? 'shrink' : 'grow'} />
            </button>
          )}
          <button onClick={() => onPatch({ min: !win.min })} title={win.min ? 'Open' : 'Fold down'} aria-label={win.min ? 'Open the window' : 'Fold the window down'}>
            <Icon name={win.min ? 'up' : 'fold'} />
          </button>
          <button onClick={onClose} title="Close" aria-label="Close the chat"><Icon name="close" /></button>
        </span>
      </header>
      {!win.min && (
        <div className="winbody">
          <Suspense fallback={<PageSkeleton />}><ChannelView chatKey={win.key} /></Suspense>
        </div>
      )}
    </section>
  )
}

function GroupName({ chatKey }: { chatKey: string }) {
  return <Suspense fallback={<>Group</>}><GroupNameInner chatKey={chatKey} /></Suspense>
}
const GroupNameInner = lazy(() => import('../pages/comms/Chat').then(m => ({
  default: ({ chatKey }: { chatKey: string }) => <>{m.useChannel(chatKey)?.name ?? 'Group'}</>,
})))
