// Quasar · designed and built by Haze
import { useRef, useState } from 'react'
import { GameFrame, Overlay, TouchPad, kbd, palette, useBest, useCanvas, useKeys, useLoop, useSwipe, type Palette } from './kit'

/* our maze: # wall, . ember, o flare, W a warden's start, P yours; the middle row wraps */
const MAZE = [
  '#####################',
  '#o.......#.#.......o#',
  '#.###.##.#.#.##.###.#',
  '#...................#',
  '#.###.#.#####.#.###.#',
  '#.....#...#...#.....#',
  '###.#.###.#.###.#.###',
  '....#.#  WWW  #.#....',
  '###.#.#.#####.#.#.###',
  '#.........P.........#',
  '#.###.###.#.###.###.#',
  '#...#.....#.....#...#',
  '###.#.#.#####.#.#.###',
  '#o....#...#...#....o#',
  '#####################',
]
const COLS = MAZE[0].length, ROWS = MAZE.length, T = 34
const W = COLS * T, H = ROWS * T
type D = 'up' | 'down' | 'left' | 'right'
const V: Record<D, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const BACK: Record<D, D> = { up: 'down', down: 'up', left: 'right', right: 'left' }
interface Mover { x: number; y: number; dir: D | null; t: number }
interface Warden extends Mover { home: [number, number]; style: 'chase' | 'ahead' | 'wander'; out: number; scared: boolean; gone: number }

const wall = (x: number, y: number) => { const r = MAZE[y]; if (!r) return true; const c = r[(x + COLS) % COLS]; return c === '#' }
const open = (m: { x: number; y: number }, d: D) => !wall(m.x + V[d][0], m.y + V[d][1])

/* Mini-games › Lantern Run. Carry your lantern round the maze and gather every ember while
   three wardens hunt you. A flare turns the tables for a few seconds. */
export function LanternRun() {
  const [canvas, ctx] = useCanvas(W, H)
  const [state, setState] = useState<'ready' | 'play' | 'paused' | 'over' | 'clear'>('ready')
  const [score, setScore] = useState(0)
  const [lives, setLives] = useState(3)
  const [level, setLevel] = useState(1)
  const [best, submit] = useBest('lanternrun')
  const col = useRef<Palette | null>(null)
  const g = useRef(world(1, 0, 3))

  function world(lvl: number, sc: number, lv: number) {
    const embers = new Set<string>(), flares = new Set<string>()
    let me: Mover = { x: 10, y: 9, dir: null, t: 0 }
    const wardens: Warden[] = []
    MAZE.forEach((r, y) => r.split('').forEach((c, x) => {
      if (c === '.') embers.add(`${x},${y}`)
      if (c === 'o') flares.add(`${x},${y}`)
      if (c === 'P') me = { x, y, dir: null, t: 0 }
      if (c === 'W') wardens.push({ x, y, dir: 'up', t: 0, home: [x, y], style: (['chase', 'ahead', 'wander'] as const)[wardens.length], out: wardens.length * 2.2, scared: false, gone: 0 })
    }))
    return { me, want: null as D | null, wardens, embers, flares, flare: 0, combo: 0, score: sc, lives: lv, level: lvl, freeze: 1.2 }
  }
  const start = () => { g.current = world(1, 0, 3); setScore(0); setLives(3); setLevel(1); col.current = palette(); setState('play') }
  const add = (n: number) => { g.current.score += n; setScore(g.current.score) }

  const KEY: Record<string, D> = { ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' }
  useKeys(k => {
    if (k === ' ' || k === 'p' || k === 'P') return setState(s => (s === 'play' ? 'paused' : s === 'paused' ? 'play' : s))
    if (KEY[k]) { if (state === 'ready' || state === 'over') start(); g.current.want = KEY[k] }
  })
  useSwipe(canvas, d => { if (state === 'ready' || state === 'over') start(); g.current.want = d })

  /* step a mover along: between tile centres it glides; at a centre, choose() picks the way */
  function step(m: Mover, speed: number, dt: number, choose: () => D | null) {
    if (m.dir === null) { m.dir = choose(); if (m.dir === null) return }
    m.t += speed * dt
    while (m.t >= 1) {
      m.t -= 1
      m.x = (m.x + V[m.dir!][0] + COLS) % COLS; m.y += V[m.dir!][1]
      const next = choose()
      if (next === null) { m.t = 0; m.dir = null; return }
      m.dir = next
    }
  }

  useLoop(state === 'play', dt => {
    const s = g.current
    if (s.freeze > 0) { s.freeze -= dt; return }
    const me = s.me
    /* you turn as soon as the way you asked for is open, and can reverse at any time */
    if (s.want && me.dir && s.want === BACK[me.dir] && me.t > 0) { me.x = (me.x + V[me.dir][0] + COLS) % COLS; me.y += V[me.dir][1]; me.t = 1 - me.t; me.dir = s.want }
    step(me, 6.6, dt, () => (s.want && open(me, s.want) ? s.want : me.dir && open(me, me.dir) ? me.dir : null))
    const k = `${me.x},${me.y}`
    if (s.embers.delete(k)) add(10)
    if (s.flares.delete(k)) { add(50); s.flare = Math.max(4, 8 - s.level); s.combo = 0; s.wardens.forEach(w => { if (!w.gone && w.out <= 0) { w.scared = true; if (w.dir) w.dir = BACK[w.dir] } }) }
    if (s.flare > 0) { s.flare -= dt; if (s.flare <= 0) s.wardens.forEach(w => (w.scared = false)) }

    const ahead: [number, number] = me.dir ? [me.x + V[me.dir][0] * 4, me.y + V[me.dir][1] * 4] : [me.x, me.y]
    for (const w of s.wardens) {
      if (w.gone > 0) { w.gone -= dt; if (w.gone <= 0) Object.assign(w, { x: w.home[0], y: w.home[1], t: 0, dir: 'up', scared: false, out: 0.6 }); continue }
      if (w.out > 0) { w.out -= dt; continue }
      const target: [number, number] = w.scared ? [Math.random() * COLS, Math.random() * ROWS] : w.style === 'chase' ? [me.x, me.y] : w.style === 'ahead' ? ahead
        : Math.hypot(w.x - me.x, w.y - me.y) > 7 ? [me.x, me.y] : [1, ROWS - 2]
      const speed = w.scared ? 3.6 : Math.min(6.4, 4.8 + s.level * 0.3)
      step(w, speed, dt, () => {
        const ways = (Object.keys(V) as D[]).filter(d => open(w, d) && d !== (w.dir ? BACK[w.dir] : null))
        const options = ways.length ? ways : (Object.keys(V) as D[]).filter(d => open(w, d))
        if (!options.length) return null
        if (w.scared && Math.random() < 0.5) return options[Math.floor(Math.random() * options.length)]
        return options.sort((a, b) => Math.hypot(w.x + V[a][0] - target[0], w.y + V[a][1] - target[1]) - Math.hypot(w.x + V[b][0] - target[0], w.y + V[b][1] - target[1]))[0]
      })
      /* meeting a warden: a scared one is caught, otherwise you are */
      const px = me.x + (me.dir ? V[me.dir][0] * me.t : 0), py = me.y + (me.dir ? V[me.dir][1] * me.t : 0)
      const wx = w.x + (w.dir ? V[w.dir][0] * w.t : 0), wy = w.y + (w.dir ? V[w.dir][1] * w.t : 0)
      if (Math.abs(px - wx) + Math.abs(py - wy) < 0.7) {
        if (w.scared) { s.combo++; add(200 * s.combo); w.gone = 3; w.scared = false }
        else {
          s.lives--; setLives(s.lives)
          if (s.lives <= 0) { setState('over'); submit(s.score); return }
          const fresh = world(s.level, s.score, s.lives)
          Object.assign(s, { me: fresh.me, wardens: fresh.wardens, flare: 0, want: null, freeze: 1.2 })
          return
        }
      }
    }
    if (!s.embers.size && !s.flares.size) {
      const lvl = s.level + 1
      g.current = world(lvl, s.score, s.lives); setLevel(lvl); setState('clear')
    }
  }, () => {
    const c = ctx(), p = col.current ?? (col.current = palette())
    if (!c) return
    const s = g.current, now = performance.now() / 1000
    c.fillStyle = p.bg; c.fillRect(0, 0, W, H)
    /* walls: rounded blocks in the theme's accent */
    c.fillStyle = p.accent + '30'; c.strokeStyle = p.accent + 'aa'; c.lineWidth = 1.5
    MAZE.forEach((r, y) => r.split('').forEach((ch, x) => { if (ch === '#') { c.beginPath(); c.roundRect(x * T + 3, y * T + 3, T - 6, T - 6, 7); c.fill(); c.stroke() } }))
    c.fillStyle = p.miss
    s.embers.forEach(k => { const [x, y] = k.split(',').map(Number); c.fillRect(x * T + T / 2 - 2.5, y * T + T / 2 - 2.5, 5, 5) })
    s.flares.forEach(k => { const [x, y] = k.split(',').map(Number); c.shadowColor = p.bad; c.shadowBlur = 12; c.fillStyle = p.bad
      c.beginPath(); c.arc(x * T + T / 2, y * T + T / 2, 6 + Math.sin(now * 6) * 1.5, 0, Math.PI * 2); c.fill(); c.shadowBlur = 0 })
    const pos = (m: Mover) => [(m.x + (m.dir ? V[m.dir][0] * m.t : 0)) * T + T / 2, (m.y + (m.dir ? V[m.dir][1] * m.t : 0)) * T + T / 2]
    /* the lantern: a warm glow around a bright core */
    const [lx, ly] = pos(s.me)
    const glow = c.createRadialGradient(lx, ly, 2, lx, ly, T * 2.2)
    glow.addColorStop(0, p.miss + '66'); glow.addColorStop(1, p.miss + '00')
    c.fillStyle = glow; c.fillRect(lx - T * 2.2, ly - T * 2.2, T * 4.4, T * 4.4)
    c.fillStyle = p.miss; c.beginPath(); c.roundRect(lx - 8, ly - 10, 16, 20, 5); c.fill()
    c.fillStyle = p.text; c.beginPath(); c.arc(lx, ly + 1, 4.5, 0, Math.PI * 2); c.fill()
    c.fillStyle = p.bg; c.fillRect(lx - 5, ly - 13, 10, 3)
    /* the wardens: diamonds with one eye that follows you */
    const tints = [p.bad, p.sales, p.comms]
    s.wardens.forEach((w, i) => {
      if (w.gone > 0) return
      const [x, y] = pos(w)
      const blink = w.scared && s.flare < 1.5 && Math.floor(now * 8) % 2
      c.fillStyle = w.scared ? (blink ? p.text : p.accent) : tints[i]
      c.beginPath(); c.moveTo(x, y - 13); c.lineTo(x + 12, y); c.lineTo(x, y + 13); c.lineTo(x - 12, y); c.closePath(); c.fill()
      const a = Math.atan2(ly - y, lx - x)
      c.fillStyle = p.bg; c.beginPath(); c.arc(x, y, 5, 0, Math.PI * 2); c.fill()
      c.fillStyle = p.text; c.beginPath(); c.arc(x + Math.cos(a) * 2, y + Math.sin(a) * 2, 2.2, 0, Math.PI * 2); c.fill()
    })
  })

  return (
    <GameFrame title="Lantern Run" tagline="Gather every ember. Keep away from the wardens." score={score} best={best}
      extra={<><div className="gstat"><span>Level</span><b>{level}</b></div><div className="gstat"><span>Lanterns</span><b>{Math.max(0, lives)}</b></div></>}
      actions={<button className="btn" onClick={start}>{state === 'play' ? 'Restart' : 'New game'}</button>}
      help={<>
        <p>Move with {kbd('←')} {kbd('↑')} {kbd('→')} {kbd('↓')} or swipe. Press a direction early and you will turn at the next opening.</p>
        <ul><li>Embers are 10, flares 50.</li><li>A flare scares the wardens for a few seconds: catch them for 200, 400, 600…</li>
          <li>The middle row wraps around the sides.</li><li>Each warden hunts differently: one follows you, one heads you off, one keeps its distance.</li></ul>
        <p>{kbd('Space')} pauses.</p>
      </>}
      overlay={state === 'ready' ? <Overlay title="Lantern Run" text="Three lanterns. Gather every ember." button="Start" onGo={start} />
        : state === 'paused' ? <Overlay title="Paused" button="Carry on" onGo={() => setState('play')} />
        : state === 'clear' ? <Overlay title={`Level ${level - 1} cleared`} text="The wardens get quicker." button={`Start level ${level}`} onGo={() => setState('play')} />
        : state === 'over' ? <Overlay title="The lantern is out" text={`Level ${level}, ${score} points${best !== null && score >= best && score > 0 ? ' - a new best!' : ''}`} button="Play again" onGo={start} />
        : null}>
      <canvas ref={canvas} style={{ width: W, aspectRatio: `${W} / ${H}` }} aria-label="Lantern Run game" />
      <TouchPad buttons={[{ label: '←', key: 'ArrowLeft' }, { label: '↑', key: 'ArrowUp' }, { label: '↓', key: 'ArrowDown' }, { label: '→', key: 'ArrowRight' }]} />
    </GameFrame>
  )
}
