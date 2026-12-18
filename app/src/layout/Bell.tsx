// Quasar · designed and built by Haze
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useMarkRead, useNotes, type Note } from '../data/notices'
import { whenText } from '../domain/dates'
import { Icon } from '../components/Icon'
import { toast } from '../components/Toast'
import { useDueAlerts } from '../data/dueAlerts'

/* which icon a notification wears, by its kind */
export function noteIcon(kind: string) {
  if (kind === 'chat') return 'chat'
  if (/^(announcement|holiday)/.test(kind)) return 'horn'
  if (/^(website|applicant)/.test(kind)) return 'globe'
  if (kind.startsWith('recruit')) return 'people'
  if (kind === 'followup-due') return 'clock'
  if (/^(leave|away|saturday)/.test(kind)) return 'calendar'
  if (/^(warning|suspension)/.test(kind)) return 'alert'
  if (/^(pay|close|wheel)/.test(kind)) return 'coin'
  if (/^(followup|sales|stage|owner)/.test(kind)) return 'funnel'
  if (/^(request|ticket)/.test(kind)) return 'inbox'
  if (kind === 'lnd') return 'book'
  return 'bell'
}

const safeDecode = (s: string) => { try { return decodeURIComponent(s) } catch { return s } }

/* A notification that arrives while you are here pops up once, and the tab title carries the
   unread count, so nothing new waits unseen behind the bell. */
function useArrivals(notes: Note[] | undefined, markRead: (ids: string[]) => void) {
  const seen = useRef<Set<string> | null>(null)
  const nav = useNavigate()
  const here = useLocation()
  const where = safeDecode(here.pathname + here.search)
  /* being where a notification points is reading it */
  useEffect(() => {
    const done = (notes ?? []).filter(n => !n.read && n.goto && safeDecode(n.goto) === where).map(n => n.id)
    if (done.length) markRead(done)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [where, notes])
  useEffect(() => {
    if (!notes) return
    if (!seen.current) { seen.current = new Set(notes.map(n => n.id)); return }   // what was there on arrival is not news
    const fresh = notes.filter(n => !seen.current!.has(n.id) && !n.read).slice(0, 3).reverse()
    notes.forEach(n => seen.current!.add(n.id))
    for (const n of fresh) {
      if (n.goto && safeDecode(n.goto) === where) continue                          // already looking at it
      toast.info(n.title, { body: n.body, icon: noteIcon(n.kind),
        onClick: () => { markRead([n.id]); if (n.goto?.startsWith('/')) nav(n.goto) } })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes])
  const unread = notes?.filter(n => !n.read).length ?? 0
  useEffect(() => {
    /* after the shell names the page (a parent's effect runs after this one) */
    const t = setTimeout(() => {
      const base = document.title.replace(/^\(\d+\+?\) /, '')
      document.title = unread ? `(${unread > 99 ? '99+' : unread}) ${base}` : base
    })
    return () => clearTimeout(t)
  }, [unread, here.pathname])
}

/* Your notifications: what is addressed to you, newest first. */
export function Bell() {
  const q = useNotes()
  const notes = q.data ?? []
  const markRead = useMarkRead()
  useArrivals(q.data, markRead)
  useDueAlerts(q.data)
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('click', off)
    return () => document.removeEventListener('click', off)
  }, [open])
  const unread = notes.filter(n => !n.read)
  return (
    <div className="bellwrap" ref={ref}>
      <button className="bell" aria-label="Notifications" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <Icon name="bell" /><b>Notifications</b>
        {unread.length > 0 && <span className="bellcount numpop" key={unread.length}>{unread.length > 99 ? '99+' : unread.length}</span>}
      </button>
      {open && (
        <div className="bellpanel">
          <div className="bellhead"><b>Notifications</b><button className="satbtn" onClick={() => markRead(unread.map(n => n.id))}>Mark all read</button></div>
          <div className="belllist">
            {notes.length ? notes.map(n => (
              <button key={n.id} className={`nrow${n.read ? ' read' : ''}`}
                onClick={() => { markRead([n.id]); if (n.goto?.startsWith('/')) { setOpen(false); nav(n.goto) } }}>
                <span className="dot" /><span className="nico"><Icon name={noteIcon(n.kind)} /></span><span className="ntxt"><b>{n.title}</b>{n.body && <small>{n.body}</small>}<time>{whenText(n.created_at)}</time></span>
              </button>
            )) : <p className="nempty">Nothing new.</p>}
          </div>
        </div>
      )}
    </div>
  )
}
