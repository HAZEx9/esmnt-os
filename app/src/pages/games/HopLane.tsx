// Quasar · designed and built by Haze
import { useRef, useState } from 'react'
import { GameFrame, Overlay, TouchPad, kbd, palette, useBest, useCanvas, useKeys, useLoop, useSwipe, type Palette } from './kit'

const COLS = 13, T = 40, VIEW = 14
const W = COLS * T, H = VIEW * T
type Kind = 'grass' | 'road' | 'river' | 'rail'
interface Thing { x: number; w: number }
interface Lane { kind: Kind; dir: 1 | -1; speed: number; things: Thing[]; trees: number[]; warn: number; train: number | null; color: number }

/* Mini-games › Hop Lane. A courier hops forward, row by row, across busy roads, rivers you
   cross on drifting rafts, and a rail line with the odd express. Go as far as you can; the
   view keeps creeping forward, so do not dawdle. */
export function HopLane() {
  const [canvas, ctx] = useCanvas(W, H)
  const [state, setState] = useState<'ready' | 'play' | 'over'>('ready')
  const [score, setScore] = useState(0)
  const [best, submit] = useBest('hoplane')
  const [why, setWhy] = useState('')
  const col = useRef<Palette | null>(null)
  const g = useRef(world())

  function lane(row: number): Lane {
    const dir = (Math.random() < 0.5 ? 1 : -1) as 1 | -1
    const hard = Math.min(1, row / 120)
    if (row < 4) return { kind: 'grass', dir, speed: 0, things: [], trees: row === 0 ? [] : treesFor(), warn: 0, train: null, color: 0 }
    const r = Math.random()
    const kind: Kind = r < 0.3 ? 'grass' : r < 0.68 ? 'road' : r < 0.9 ? 'river' : 'rail'
    if (kind === 'grass') return { kind, dir, speed: 0, things: [], trees: treesFor(), warn: 0, train: null, color: 0 }
    if (kind === 'rail') return { kind, dir, speed: 900, things: [], trees: [], warn: 0, train: null, color: 0 }
    const speed = (kind === 'road' ? 60 + Math.random() * 90 : 40 + Math.random() * 50) * (1 + hard)
    const things: Thing[] = []
    const gap = kind === 'road' ? 3.5 + Math.random() * 3 - hard * 1.5 : 1.6 + Math.random() * 1.4 + hard
    const size = kind === 'road' ? (Math.random() < 0.25 ? 2 : 1) : 2 + Math.floor(Math.random() * 2)
    for (let x = Math.random() * 3; x < COLS + 6; x += size + gap) things.push({ x: x * T, w: size * T })
    return { kind, dir, speed, things, trees: [], warn: 0, train: null, color: Math.floor(Math.random() * 4) }
  }
  function treesFor() { const t: number[] = []; for (let c = 0; c < COLS; c++) if (c !== 6 && Math.random() < 0.16) t.push(c); return t }
  function world() {
    return { lanes: Array.from({ length: VIEW + 6 }, (_, i) => lane(i)), px: 6, py: 1, fx: 6 * T, best: 1, cam: 0, hop: 0, dead: false, ride: 0 }
  }
  const laneAt = (row: number) => {
    const s = g.current
    while (s.lanes.length <= row + VIEW) s.lanes.push(lane(s.lanes.length))
    return s.lanes[row]
  }
  const start = () => { g.current = world(); setScore(0); setWhy(''); col.current = palette(); setState('play') }
  const die = (reason: string) => { if (g.current.dead) return; g.current.dead = true; setWhy(reason); setState('over'); submit(g.current.best - 1) }

  function hop(dx: number, dy: number) {
    const s = g.current
    if (state !== 'play' || s.dead) return
    const nx = s.px + dx, ny = s.py + dy
    if (nx < 0 || nx >= COLS || ny < 0 || ny < Math.floor(s.cam)) return
    if (laneAt(ny).trees.includes(Math.round(nx))) return        // trees block the way
    s.px = nx; s.py = ny; s.fx = nx * T; s.hop = 1
    if (ny + 1 > s.best) { s.best = ny + 1; setScore(s.best - 1) }
  }
  const DIR: Record<string, [number, number]> = { ArrowUp: [0, 1], w: [0, 1], W: [0, 1], ArrowDown: [0, -1], s: [0, -1], S: [0, -1], ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0], ArrowRight: [1, 0], d: [1, 0], D: [1, 0] }
  useKeys(k => { if (DIR[k]) { if (state !== 'play') start(); else hop(DIR[k][0], DIR[k][1]) } })
  const SWIPE: Record<string, [number, number]> = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] }
  useSwipe(canvas, d => { if (state !== 'play') return start(); hop(SWIPE[d][0], SWIPE[d][1]) })

  useLoop(state === 'play', dt => {
    const s = g.current
    if (s.dead) return
    s.hop = Math.max(0, s.hop - dt * 7)
    /* the view creeps forward, faster the further ahead you are */
    s.cam += dt * (0.25 + Math.max(0, s.py - s.cam - 6) * 0.6)
    if (s.py < s.cam - 0.4) return die('Too slow - the lane closed behind you')
    for (let r = Math.floor(s.cam); r < s.cam + VIEW + 2; r++) {
      const l = laneAt(r)
      for (const t of l.things) { t.x += l.dir * l.speed * dt; const span = (COLS + 6) * T; if (l.dir > 0 && t.x > W + 2 * T) t.x -= span; if (l.dir < 0 && t.x + t.w < -2 * T) t.x += span }
      if (l.kind === 'rail') {
        if (l.train === null && Math.random() < dt * 0.18) { l.warn = 1.3; l.train = l.dir > 0 ? -14 * T : W + 2 * T }
        if (l.warn > 0) l.warn -= dt
        else if (l.train !== null) { l.train += l.dir * l.speed * dt; if (l.train < -16 * T || l.train > W + 16 * T) l.train = null }
      }
    }
    const l = laneAt(s.py), cx = s.fx + T / 2
    if (l.kind === 'road' && l.things.some(t => cx > t.x + 4 && cx < t.x + t.w - 4)) return die('Hit by traffic')
    if (l.kind === 'rail' && l.warn <= 0 && l.train !== null && cx > l.train && cx < l.train + 12 * T) return die('Caught by the express')
    if (l.kind === 'river') {
      const raft = l.things.find(t => cx > t.x && cx < t.x + t.w)
      if (!raft) return die('Fell in the river')
      s.fx += l.dir * l.speed * dt; s.px = s.fx / T
      if (s.fx < -T / 2 || s.fx > W - T / 2) return die('Drifted off the edge')
    } else { s.px = Math.round(s.px); s.fx += (s.px * T - s.fx) * Math.min(1, dt * 20) }
  }, () => {
    const c = ctx(), p = col.current ?? (col.current = palette())
    if (!c) return
    const s = g.current
    const yOf = (row: number) => H - (row - s.cam + 1) * T
    c.fillStyle = p.bg; c.fillRect(0, 0, W, H)
    for (let r = Math.floor(s.cam) - 1; r < s.cam + VIEW + 1; r++) {
      const l = laneAt(Math.max(0, r)), y = yOf(r)
      if (l.kind === 'grass') {
        c.fillStyle = r % 2 ? p.ok + '26' : p.ok + '1c'; c.fillRect(0, y, W, T)
        for (const t of l.trees) { c.fillStyle = p.ok; c.beginPath(); c.arc(t * T + T / 2, y + T / 2, T * 0.34, 0, Math.PI * 2); c.fill() }
      } else if (l.kind === 'road') {
        c.fillStyle = p.panel; c.fillRect(0, y, W, T)
        c.fillStyle = p.line; for (let x = 0; x < W; x += 40) c.fillRect(x + 8, y + T - 2, 20, 2)
        const tints = [p.bad, p.miss, p.accent, p.sales]
        for (const t of l.things) {
          c.fillStyle = tints[l.color]; c.beginPath(); c.roundRect(t.x + 3, y + 6, t.w - 6, T - 12, 7); c.fill()
          c.fillStyle = p.bg + 'aa'; c.fillRect(l.dir > 0 ? t.x + t.w - 16 : t.x + 8, y + 10, 8, T - 20)
        }
      } else if (l.kind === 'river') {
        c.fillStyle = p.accent + '33'; c.fillRect(0, y, W, T)
        for (const t of l.things) { c.fillStyle = p.ops; c.beginPath(); c.roundRect(t.x + 2, y + 7, t.w - 4, T - 14, 6); c.fill()
          c.strokeStyle = p.bg + '55'; c.lineWidth = 1; for (let x = t.x + 12; x < t.x + t.w - 6; x += 14) { c.beginPath(); c.moveTo(x, y + 9); c.lineTo(x, y + T - 9); c.stroke() } }
      } else {
        c.fillStyle = p.panel; c.fillRect(0, y, W, T)
        c.fillStyle = p.mute + '66'; for (let x = 0; x < W; x += 14) c.fillRect(x, y + 6, 4, T - 12)
        c.fillRect(0, y + 11, W, 3); c.fillRect(0, y + T - 14, W, 3)
        if (l.warn > 0 && Math.floor(l.warn * 6) % 2) { c.fillStyle = p.bad; c.beginPath(); c.arc(W - 14, y + T / 2, 6, 0, Math.PI * 2); c.fill() }
        if (l.warn <= 0 && l.train !== null) { c.fillStyle = p.text; c.beginPath(); c.roundRect(l.train, y + 4, 12 * T, T - 8, 8); c.fill()
          c.fillStyle = p.accent; for (let x = l.train + 20; x < l.train + 12 * T - 20; x += 34) c.fillRect(x, y + 10, 18, 9) }
      }
    }
    /* the courier: a little square with a satchel, squashing as it hops */
    const y = yOf(s.py), squash = Math.sin(s.hop * Math.PI) * 6
    c.fillStyle = s.dead ? p.mute : p.text
    c.beginPath(); c.roundRect(s.fx + 9, y + 8 - squash, T - 18, T - 16 + squash / 2, 6); c.fill()
    c.fillStyle = p.primary; c.fillRect(s.fx + 9, y + T / 2 - squash / 2, T - 18, 5)
  })

  return (
    <GameFrame title="Hop Lane" tagline="Cross roads, rivers and rails - and keep moving." score={score} best={best}
      actions={<button className="btn" onClick={start}>{state === 'play' ? 'Restart' : 'New game'}</button>}
      help={<>
        <p>Hop with {kbd('↑')} {kbd('←')} {kbd('→')} {kbd('↓')} (or swipe).</p>
        <ul><li>Dodge the traffic.</li><li>Rivers: ride the rafts, do not touch the water, and do not drift off the edge.</li>
          <li>Rails: a red light blinks before the express comes through.</li><li>Trees block your way.</li><li>The view keeps moving forward, so keep going.</li></ul>
        <p>Your score is how many rows you got.</p>
      </>}
      overlay={state === 'ready' ? <Overlay title="Hop Lane" text="How far can you get?" button="Start" onGo={start} />
        : state === 'over' ? <Overlay title={why} text={`${score} rows${best !== null && score >= best && score > 0 ? ' - a new best!' : ''}`} button="Try again" onGo={start} />
        : null}>
      <canvas ref={canvas} style={{ width: W, aspectRatio: `${W} / ${H}` }} aria-label="Hop Lane game" />
      <TouchPad buttons={[{ label: '←', key: 'ArrowLeft' }, { label: '↑', key: 'ArrowUp', wide: true }, { label: '↓', key: 'ArrowDown' }, { label: '→', key: 'ArrowRight' }]} />
    </GameFrame>
  )
}
