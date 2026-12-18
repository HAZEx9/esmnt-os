// Quasar · designed and built by Haze
import { useRef, useState } from 'react'
import { GameFrame, Overlay, TouchPad, kbd, palette, useBest, useCanvas, useKeys, useLoop, useSwipe, type Palette } from './kit'

const COLS = 26, ROWS = 18, CELL = 26
const W = COLS * CELL, H = ROWS * CELL
type P = { x: number; y: number }
const DIRS: Record<string, P> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }
const KEYDIR: Record<string, string> = { ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' }

/* Mini-games › Snake. Eat, grow, and do not bite yourself or the walls. A gold apple now
   and then is worth five, and the snake speeds up as it grows. */
export function Snake() {
  const [canvas, ctx] = useCanvas(W, H)
  const [state, setState] = useState<'ready' | 'play' | 'paused' | 'over'>('ready')
  const [score, setScore] = useState(0)
  const [best, submit] = useBest('snake')
  const g = useRef(fresh())
  const col = useRef<Palette | null>(null)

  function fresh() {
    const body = [{ x: 8, y: 9 }, { x: 7, y: 9 }, { x: 6, y: 9 }]
    return { body, dir: 'right', queue: [] as string[], food: { x: 16, y: 9 }, gold: null as (P & { t: number }) | null, acc: 0, eaten: 0, score: 0 }
  }
  const free = (): P => {
    for (;;) {
      const p = { x: Math.floor(Math.random() * COLS), y: Math.floor(Math.random() * ROWS) }
      if (!g.current.body.some(b => b.x === p.x && b.y === p.y)) return p
    }
  }
  const start = () => { g.current = fresh(); setScore(0); col.current = palette(); setState('play') }
  const turn = (d: string) => {
    const s = g.current, last = s.queue.at(-1) ?? s.dir
    const a = DIRS[d], b = DIRS[last]
    if (a.x === -b.x && a.y === -b.y) return        // no turning straight back
    if (d !== last && s.queue.length < 3) s.queue.push(d)
  }

  useKeys(k => {
    if (k === ' ' || k === 'p' || k === 'P') { setState(s => (s === 'play' ? 'paused' : s === 'paused' ? 'play' : s)); return }
    if (KEYDIR[k]) { if (state === 'ready' || state === 'over') start(); turn(KEYDIR[k]) }
  })
  useSwipe(canvas, d => { if (state !== 'play') start(); turn(d) })

  useLoop(state === 'play', dt => {
    const s = g.current
    const speed = Math.min(16, 7 + s.eaten * 0.18)        // squares a second
    s.acc += dt * speed
    if (s.gold) { s.gold.t -= dt; if (s.gold.t <= 0) s.gold = null }
    while (s.acc >= 1) {
      s.acc -= 1
      if (s.queue.length) s.dir = s.queue.shift()!
      const d = DIRS[s.dir], head = { x: s.body[0].x + d.x, y: s.body[0].y + d.y }
      const hitSelf = s.body.slice(0, -1).some(b => b.x === head.x && b.y === head.y)
      if (head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS || hitSelf) {
        setState('over'); submit(s.score); return
      }
      s.body.unshift(head)
      if (head.x === s.food.x && head.y === s.food.y) {
        s.eaten++; add(1); s.food = free()
        if (!s.gold && Math.random() < 0.18) s.gold = { ...free(), t: 6 }
      } else if (s.gold && head.x === s.gold.x && head.y === s.gold.y) {
        s.eaten++; add(5); s.gold = null
      } else s.body.pop()
    }
  }, () => {
    const c = ctx(), p = col.current ?? (col.current = palette())
    if (!c) return
    c.fillStyle = p.bg; c.fillRect(0, 0, W, H)
    c.fillStyle = p.line
    for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) if ((x + y) % 2) c.fillRect(x * CELL, y * CELL, CELL, CELL)
    const s = g.current
    const t = performance.now() / 1000
    /* the apple pulses a little; the gold one glows */
    const dot = (q: P, color: string, r: number) => { c.fillStyle = color; c.beginPath(); c.arc(q.x * CELL + CELL / 2, q.y * CELL + CELL / 2, r, 0, Math.PI * 2); c.fill() }
    dot(s.food, p.bad, CELL * (0.34 + Math.sin(t * 5) * 0.03))
    if (s.gold) { c.shadowColor = p.miss; c.shadowBlur = 14; dot(s.gold, p.miss, CELL * 0.36); c.shadowBlur = 0 }
    s.body.forEach((b, i) => {
      const k = 1 - i / Math.max(8, s.body.length) * 0.55
      c.globalAlpha = k
      c.fillStyle = i === 0 ? p.ok : p.comms
      const pad = i === 0 ? 2 : 3
      c.beginPath(); c.roundRect(b.x * CELL + pad, b.y * CELL + pad, CELL - pad * 2, CELL - pad * 2, 7); c.fill()
    })
    c.globalAlpha = 1
    const h = s.body[0], d = DIRS[s.dir]
    c.fillStyle = p.bg
    for (const side of [-1, 1]) c.fillRect(h.x * CELL + CELL / 2 + d.x * 5 + d.y * side * 5 - 2, h.y * CELL + CELL / 2 + d.y * 5 + d.x * side * 5 - 2, 4, 4)
  })

  const add = (n: number) => { g.current.score += n; setScore(g.current.score) }

  return (
    <GameFrame title="Snake" tagline="Eat, grow, and do not bite your own tail." score={score} best={best}
      actions={<button className="btn" onClick={start}>{state === 'play' ? 'Restart' : 'New game'}</button>}
      help={<>
        <p>Steer with {kbd('←')} {kbd('↑')} {kbd('→')} {kbd('↓')} or {kbd('W')} {kbd('A')} {kbd('S')} {kbd('D')}; swipe on a touch screen.</p>
        <ul><li>Red apples are worth 1.</li><li>Gold apples are worth 5, and vanish after a few seconds.</li><li>You speed up as you grow.</li></ul>
        <p>{kbd('Space')} pauses.</p>
      </>}
      overlay={state === 'ready' ? <Overlay title="Snake" text="Press an arrow key or swipe to start." button="Start" onGo={start} />
        : state === 'paused' ? <Overlay title="Paused" button="Carry on" onGo={() => setState('play')} />
        : state === 'over' ? <Overlay title="Game over" text={`You scored ${score}${best !== null && score >= best && score > 0 ? ' - a new best!' : ''}`} button="Play again" onGo={start} />
        : null}>
      <canvas ref={canvas} style={{ width: W, aspectRatio: `${W} / ${H}` }} aria-label="Snake game" />
      <TouchPad buttons={[{ label: '←', key: 'ArrowLeft' }, { label: '↑', key: 'ArrowUp' }, { label: '↓', key: 'ArrowDown' }, { label: '→', key: 'ArrowRight' }]} />
    </GameFrame>
  )
}
