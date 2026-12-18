// Quasar · designed and built by Haze
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from '../../components/Icon'
import '../../styles/games.css'

/* What every mini-game shares: the frame (title, score, best, a few buttons, how to play),
   a best score kept on this device, the theme's colours for drawing, and a game loop. */

/** your best score for a game, on this device */
export function useBest(game: string, lowerIsBetter = false) {
  const key = `quasar:best:${game}`
  const [best, setBest] = useState<number | null>(() => { try { const v = localStorage.getItem(key); return v === null ? null : Number(v) } catch { return null } })
  const submit = useCallback((score: number) => {
    setBest(b => {
      const better = b === null || (lowerIsBetter ? score < b : score > b)
      if (!better) return b
      try { localStorage.setItem(key, String(score)) } catch { /* private mode: it just will not stick */ }
      return score
    })
  }, [key, lowerIsBetter])
  return [best, submit] as const
}

/** the theme's colours, read when a game starts, so it matches light and dark */
export function palette() {
  const css = getComputedStyle(document.documentElement)
  const v = (n: string, d: string) => css.getPropertyValue(n).trim() || d
  return {
    bg: v('--ink', '#0d0f14'), panel: v('--chrome', '#15181f'), line: v('--line', '#262a33'), text: v('--text', '#e8eaf0'), mute: v('--mute', '#8b8f99'),
    primary: v('--primary', '#6A5BFF'), accent: v('--accent', '#3FE9FF'), ok: v('--ok', '#3ccf8e'), bad: v('--bad', '#ff5c6c'), miss: v('--miss', '#f5b84a'),
    sales: v('--c-sales', '#B197FC'), comms: v('--c-comms', '#4FD1C5'), books: v('--c-books', '#f78fb3'), ops: v('--c-ops', '#ff9f43'),
  }
}
export type Palette = ReturnType<typeof palette>

/** a fixed-step loop: update(dt) about 60 times a second while running, draw() every frame */
export function useLoop(running: boolean, update: (dt: number) => void, draw: () => void) {
  const u = useRef(update), d = useRef(draw)
  u.current = update; d.current = draw
  useEffect(() => {
    let raf = 0, last = performance.now(), acc = 0
    const STEP = 1000 / 60
    const tick = (t: number) => {
      acc += Math.min(250, t - last); last = t
      if (running) while (acc >= STEP) { u.current(STEP / 1000); acc -= STEP }
      else acc = 0
      d.current()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [running])
}

/** keys held down right now, plus a callback for each press */
export function useKeys(onPress?: (key: string, e: KeyboardEvent) => void) {
  const held = useRef(new Set<string>())
  const press = useRef(onPress)
  press.current = onPress
  useEffect(() => {
    const GAME = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ']
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('input, textarea, select')) return   /* touch buttons send theirs from the window */
      if (GAME.includes(e.key)) e.preventDefault()
      if (!held.current.has(e.key)) press.current?.(e.key, e)
      held.current.add(e.key)
    }
    const up = (e: KeyboardEvent) => held.current.delete(e.key)
    const blur = () => held.current.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur) }
  }, [])
  return held
}

/** a swipe on the element: up, down, left or right */
export function useSwipe(el: React.RefObject<HTMLElement | null>, on: (dir: 'up' | 'down' | 'left' | 'right') => void) {
  const cb = useRef(on); cb.current = on
  useEffect(() => {
    const node = el.current
    if (!node) return
    let x = 0, y = 0
    const start = (e: TouchEvent) => { x = e.touches[0].clientX; y = e.touches[0].clientY }
    const end = (e: TouchEvent) => {
      const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return
      cb.current(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up')
    }
    node.addEventListener('touchstart', start, { passive: true })
    node.addEventListener('touchend', end, { passive: true })
    return () => { node.removeEventListener('touchstart', start); node.removeEventListener('touchend', end) }
  }, [el])
}

/** a canvas drawn at the screen's pixel density, sized w x h in game units */
export function useCanvas(w: number, h: number) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = w * dpr; c.height = h * dpr
    c.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0)
  }, [w, h])
  const ctx = () => ref.current?.getContext('2d') ?? null
  return [ref, ctx] as const
}

export function GameFrame({ title, tagline, score, scoreLabel = 'Score', best, extra, actions, help, children, overlay }: {
  title: string; tagline: string; score?: number | string; scoreLabel?: string; best?: number | null; extra?: ReactNode
  actions?: ReactNode; help: ReactNode; children: ReactNode; overlay?: ReactNode
}) {
  return (
    <div className="page wide gamepage">
      <header className="gamehead">
        <div className="gametitle"><h1>{title}</h1><p>{tagline}</p></div>
        <div className="gamestats">
          {score !== undefined && <div className="gstat"><span>{scoreLabel}</span><b className="numpop" key={String(score)}>{score}</b></div>}
          {best !== undefined && <div className="gstat"><span>Best</span><b>{best ?? '–'}</b></div>}
          {extra}
        </div>
        <div className="gameacts">{actions}</div>
      </header>
      <div className="gamebody">
        <div className="gamestage">{children}{overlay}</div>
        <aside className="gamehelp"><h2><Icon name="board" /> How to play</h2>{help}</aside>
      </div>
    </div>
  )
}

/** the card over a game when it is waiting to start, paused, or over */
export function Overlay({ title, text, button, onGo }: { title: string; text?: string; button: string; onGo: () => void }) {
  return (
    <div className="goverlay" role="dialog" aria-label={title}>
      <div className="gocard">
        <h2>{title}</h2>
        {text && <p>{text}</p>}
        <button className="btn" onClick={onGo} autoFocus>{button}</button>
      </div>
    </div>
  )
}

/** on-screen buttons for touch screens */
export function TouchPad({ buttons }: { buttons: { label: string; key: string; wide?: boolean; hold?: boolean }[] }) {
  const fire = (key: string, type: 'keydown' | 'keyup') => window.dispatchEvent(new KeyboardEvent(type, { key }))
  return (
    <div className="touchpad" aria-hidden="true">
      {buttons.map(b => (
        <button key={b.key} className={b.wide ? 'wide' : ''}
          onPointerDown={e => { e.preventDefault(); fire(b.key, 'keydown'); if (!b.hold) setTimeout(() => fire(b.key, 'keyup'), 60) }}
          onPointerUp={() => b.hold && fire(b.key, 'keyup')} onPointerLeave={() => b.hold && fire(b.key, 'keyup')}>{b.label}</button>
      ))}
    </div>
  )
}
export const kbd = (k: string) => <kbd className="gkbd">{k}</kbd>
