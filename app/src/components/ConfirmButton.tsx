// Quasar · designed and built by Haze
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { toast } from './Toast'

/* A button that confirms in place, with no pop-up: the first press turns the button itself
   into its question ("Clock out?") with a small Cancel beside it; the second press does it.
   While it runs it says so, and when it is done the same button says what happened
   ("Clocked out ✓") for a moment, or why it did not, in red. Left alone, an armed button
   goes back to normal after a few seconds; Esc or a press elsewhere does the same.
   run() may return a sentence: that is a refusal ("Lunch opens at 1:00") and shows as one.
   Pass confirm={false} for an action that needs no question, only the answer.
   When the action swaps the button for another (Clock in becomes Clock out), give both the
   same slot: the one that appears carries on saying "Clocked in ✓". <Flash slot/> does the
   same where nothing replaces it. */

const flashes = new Map<string, { msg: string; until: number }>()
/* the screen often swaps the button before the save comes back (it shows the change at once),
   so the answer is sent to whichever button holds the slot by then */
type Heard = (st: ConfirmState, msg: string) => void
const ears = new Map<string, Set<Heard>>()
const busySlots = new Set<string>()
function tellSlot(slot: string | undefined, st: ConfirmState, msg: string) {
  if (!slot) return
  if (st === 'done') flashes.set(slot, { msg, until: Date.now() + DONE_MS })
  ears.get(slot)?.forEach(h => h(st, msg))
}
const flashOf = (slot?: string) => { const f = slot ? flashes.get(slot) : undefined; return f && f.until > Date.now() ? f : null }

export type ConfirmState = 'idle' | 'armed' | 'busy' | 'done' | 'err'
interface Props {
  className: string
  children: ReactNode | ((s: ConfirmState, msg: string) => ReactNode)
  run: () => Promise<string | void | unknown>
  confirm?: string | false          // the question on the armed button
  done: string                      // what the button says once it worked
  disabled?: boolean
  title?: string
  style?: CSSProperties
  ariaDisabled?: boolean
  slot?: string
}

const ARMED_MS = 5000, DONE_MS = 1800, ERR_MS = 4000

export function ConfirmButton({ className, children, run, confirm = false, done, disabled, title, style, ariaDisabled, slot }: Props) {
  const [s, setS] = useState<ConfirmState>(() => (slot && busySlots.has(slot) ? 'busy' : flashOf(slot) ? 'done' : 'idle'))
  const [msg, setMsg] = useState(() => flashOf(slot)?.msg ?? '')
  const wrap = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!slot) return
    const h: Heard = (st, m) => { setS(st); setMsg(m) }
    const set = ears.get(slot) ?? new Set<Heard>()
    ears.set(slot, set); set.add(h)
    return () => { set.delete(h) }
  }, [slot])
  const say = (st: ConfirmState, m: string) => { if (slot) tellSlot(slot, st, m); else { setS(st); setMsg(m) } }

  /* an armed or answered button settles back on its own */
  useEffect(() => {
    if (s === 'idle' || s === 'busy') return
    const t = setTimeout(() => setS('idle'), s === 'armed' ? ARMED_MS : s === 'done' ? DONE_MS : ERR_MS)
    if (s !== 'armed') return () => clearTimeout(t)
    const away = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setS('idle') }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setS('idle') }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => { clearTimeout(t); document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) }
  }, [s])

  async function go() {
    if (slot) busySlots.add(slot)
    say('busy', '')
    try {
      const why = await run()
      toast.handled()
      if (slot) busySlots.delete(slot)
      if (typeof why === 'string' && why) say('err', why)
      else { say('done', done); navigator.vibrate?.(30) }
    } catch (e) {
      toast.handled()
      if (slot) busySlots.delete(slot)
      say('err', friendlyMsg(e))
    }
  }
  function press() {
    if (s === 'busy') return
    if (s === 'armed' || !confirm) void go()
    else { setMsg(confirm); setS('armed') }
  }

  const label = typeof children === 'function' ? children(s, msg)
    : s === 'idle' ? children
    : s === 'busy' ? <span className="cfmsg">Working…</span>
    : s === 'done' ? <span className="cfmsg"><Tick />{msg}</span>
    : <span className="cfmsg">{msg}</span>
  return (
    <span className={`cfwrap${s !== 'idle' ? ` cf-${s}` : ''}`} ref={wrap}>
      <button className={`${className} cf${s !== 'idle' ? ` cf-${s}` : ''}`} disabled={disabled || s === 'busy'} title={s === 'idle' ? title : undefined}
        style={style} aria-disabled={ariaDisabled || undefined} aria-live="polite" onClick={press}>{label}</button>
      {s === 'armed' && <button className="cfcancel" onClick={() => setS('idle')} aria-label="Cancel">Cancel</button>}
    </span>
  )
}

/** where a slot's button went away, its "done" still shows for a moment */
export function Flash({ slot, className = '' }: { slot: string; className?: string }) {
  const [f, setF] = useState(() => flashOf(slot))
  useEffect(() => {
    const h: Heard = st => { if (st === 'done') setF(flashOf(slot)) }
    const set = ears.get(slot) ?? new Set<Heard>()
    ears.set(slot, set); set.add(h)
    return () => { set.delete(h) }
  }, [slot])
  useEffect(() => {
    if (!f) return
    const t = setTimeout(() => setF(null), Math.max(0, f.until - Date.now()))
    return () => clearTimeout(t)
  }, [f])
  return f ? <span className={`cfflash ${className}`} role="status"><Tick />{f.msg}</span> : null
}

function Tick() {
  return <svg className="cftick" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.4 2.9 2.9 6.1-6.3" /></svg>
}
function friendlyMsg(e: unknown) {
  const m = e instanceof Error ? e.message : String(e ?? '')
  return /failed to fetch|network/i.test(m) ? 'No connection - try again' : m || 'That did not work - try again'
}
