// Quasar · designed and built by Haze
import { useEffect, useState } from 'react'
import { Icon } from './Icon'

/* One way to say "that worked", "that did not" and "this just happened", everywhere.
     toast('Saved')                 the kind is read from the words and from lib/feedback
     toast.ok('Login created')      a success, with a tick
     toast.err(e)                   a failure, in plain words, kept on screen longer
     toast.info('New message', { body, onClick })   something that happened, clickable
   <ToastHost/> is mounted once at the root. lib/feedback adds the automatic ones: every save
   the server accepts or refuses gets one, unless the screen already said something itself. */

export type ToastKind = 'ok' | 'err' | 'info' | 'note'
export interface ToastOpts { body?: string; onClick?: () => void; ms?: number; icon?: string }
interface Item extends ToastOpts { id: number; msg: string; kind: ToastKind; auto: boolean }

type Listener = (t: Item) => void
const listeners = new Set<Listener>()
let seq = 0
let lastExplicit = 0
let lastFailure = 0

/** when the screen last showed a toast of its own (lib/feedback stays quiet after one) */
export const lastToastAt = () => lastExplicit
/** lib/feedback marks a refused save, so the screen's own message about it shows as an error */
export const markFailure = () => { lastFailure = Date.now() }

/* raw database and network wording, said the way a person would */
export function friendly(raw: unknown): string {
  const m = typeof raw === 'string' ? raw : raw instanceof Error ? raw.message : (raw as { message?: string })?.message ?? ''
  if (!m) return 'Something went wrong. Try again.'
  if (/row-level security|permission denied|not allowed|42501|\b403\b/i.test(m)) return 'You do not have permission to do that.'
  if (/failed to fetch|networkerror|network request failed|load failed/i.test(m)) return 'No connection. Check the internet and try again.'
  if (/jwt|token.*expired|\b401\b|not signed in/i.test(m)) return 'You were signed out. Sign in again, then try once more.'
  if (/duplicate key|already exists|23505/i.test(m)) return 'That already exists.'
  if (/violates check constraint|23514/i.test(m)) return 'Some of that is not allowed. Check the fields and try again.'
  if (/violates foreign key|23503/i.test(m)) return 'Something else still points at this, so it cannot change yet.'
  if (/violates not-null|23502/i.test(m)) return 'A required field is empty.'
  return m
}

const ERRISH = /^(could not|couldn.?t|cannot|can.?t|unable|failed|error)\b|\b(failed|is blocked|not allowed|permission|denied|try again|went wrong|no connection|signed out)\b/i
const OKISH = /\b(saved|added|created|removed|deleted|sent|copied|done|updated|filed|approved|rejected|restored|suspended|booked|posted|uploaded|brought in|backed up|reset|recorded|issued|withdrawn|cleared|moved|scheduled|archived|marked|set|changed|published|assigned|invited)\b/i

function show(msg: string, kind: ToastKind, opts: ToastOpts = {}, auto = false) {
  if (!auto) lastExplicit = Date.now()
  const item: Item = { id: ++seq, msg, kind, auto, ...opts }
  listeners.forEach(l => l(item))
}

function guess(msg: string): ToastKind {
  if (Date.now() - lastFailure < 2000 || ERRISH.test(msg)) return 'err'
  if (OKISH.test(msg)) return 'ok'
  return 'note'
}

/** a toast; its kind is worked out from the words and from whether a save just failed */
export function toast(msg: string, opts?: ToastOpts) {
  const kind = guess(msg)
  show(kind === 'err' ? friendly(msg) : msg, kind, opts)
}
toast.ok = (msg: string, opts?: ToastOpts) => show(msg, 'ok', opts)
toast.err = (e: unknown, opts?: ToastOpts) => show(friendly(e), 'err', opts)
toast.info = (msg: string, opts?: ToastOpts) => show(msg, 'info', opts)
/** the screen answered in place (the pressed button changed), so no toast is needed */
toast.handled = () => { lastExplicit = Date.now() }
/** for lib/feedback only: a toast the screen did not ask for, replaced by any it does */
toast.auto = (msg: string, kind: ToastKind) => show(msg, kind, {}, true)

const ICON: Record<ToastKind, string> = { ok: 'check', err: 'alert', info: 'bell', note: '' }
const STAY: Record<ToastKind, number> = { ok: 2400, note: 3000, info: 6000, err: 6000 }
const MAX = 3
let dropOne: ((id: number) => void) | null = null

export function ToastHost() {
  const [items, setItems] = useState<Item[]>([])
  useEffect(() => {
    const timers = new Map<number, ReturnType<typeof setTimeout>>()
    const drop = (id: number) => { clearTimeout(timers.get(id)); timers.delete(id); setItems(l => l.filter(t => t.id !== id)) }
    const l: Listener = t => {
      setItems(list => {
        /* the screen's own message replaces an automatic one; the same words twice show once */
        const keep = list.filter(x => !(t.auto ? false : x.auto) && !(x.msg === t.msg && x.kind === t.kind))
        for (const x of list) if (!keep.includes(x)) { clearTimeout(timers.get(x.id)); timers.delete(x.id) }
        const next = [...keep, t]
        for (const x of next.slice(0, Math.max(0, next.length - MAX))) { clearTimeout(timers.get(x.id)); timers.delete(x.id) }
        return next.slice(-MAX)
      })
      timers.set(t.id, setTimeout(() => drop(t.id), t.ms ?? STAY[t.kind]))
    }
    listeners.add(l)
    dropOne = drop
    return () => { listeners.delete(l); timers.forEach(clearTimeout) }
  }, [])
  if (!items.length) return null
  const close = (id: number) => dropOne?.(id)
  return (
    <div className="toasts" role="status" aria-live="polite">
      {items.map(t => {
        const icon = t.icon ?? ICON[t.kind]
        const inner = <>
          {icon && <span className="tico"><Icon name={icon} /></span>}
          <span className="tmsg"><b>{t.msg}</b>{t.body && <small>{t.body}</small>}</span>
        </>
        return t.onClick
          ? <button key={t.id} className={`toast ${t.kind}`} onClick={() => { t.onClick!(); close(t.id) }}>{inner}</button>
          : <div key={t.id} className={`toast ${t.kind}`} role={t.kind === 'err' ? 'alert' : undefined} onClick={() => close(t.id)}>{inner}</div>
      })}
    </div>
  )
}
