// Quasar · designed and built by Haze
import { useRef, useState } from 'react'
import { GameFrame, Overlay, TouchPad, kbd, palette, useBest, useCanvas, useKeys, useLoop, type Palette } from './kit'

const W = 820, H = 520
interface Rock { x: number; y: number; vx: number; vy: number; r: number; size: 1 | 2 | 3; spin: number; a: number; shape: number[]; hue: number }
interface Shot { x: number; y: number; vx: number; vy: number; life: number }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; color: string }
const wrap = (v: number, max: number) => (v < -40 ? v + max + 80 : v > max + 40 ? v - max - 80 : v)
const POINTS = { 3: 20, 2: 50, 1: 100 }

/* Mini-games › Rock Drift. Pilot a little ship through a drifting crystal field: break the
   big rocks into smaller ones, then clear them for the next wave. The edges wrap around. */
export function RockDrift() {
  const [canvas, ctx] = useCanvas(W, H)
  const [state, setState] = useState<'ready' | 'play' | 'paused' | 'over'>('ready')
  const [score, setScore] = useState(0)
  const [lives, setLives] = useState(3)
  const [wave, setWave] = useState(1)
  const [best, submit] = useBest('rockdrift')
  const col = useRef<Palette | null>(null)
  const g = useRef(world(1))

  function rock(size: 1 | 2 | 3, x?: number, y?: number, speed = 1): Rock {
    const r = size * 15 + 6, a = Math.random() * Math.PI * 2
    const pos = x !== undefined ? { x, y: y! } : Math.random() < 0.5 ? { x: Math.random() * W, y: -30 } : { x: -30, y: Math.random() * H }
    const v = (0.6 + Math.random() * 0.9) * (4 - size) * 22 * speed
    return { ...pos, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r, size, spin: (Math.random() - 0.5) * 1.6, a: 0, hue: Math.floor(Math.random() * 3),
      shape: Array.from({ length: 9 }, () => 0.75 + Math.random() * 0.35) }
  }
  function world(n: number) {
    return {
      ship: { x: W / 2, y: H / 2, vx: 0, vy: 0, a: -Math.PI / 2, safe: 2.5, cool: 0 },
      rocks: Array.from({ length: 3 + n }, () => rock(3, undefined, undefined, 1 + n * 0.06)), shots: [] as Shot[], sparks: [] as Spark[],
      score: 0, lives: 3, wave: n, next: 0,
    }
  }
  const start = () => { g.current = world(1); setScore(0); setLives(3); setWave(1); col.current = palette(); setState('play') }
  const burst = (x: number, y: number, color: string, n: number) => {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 160; g.current.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.5, color }) }
  }

  const held = useKeys(k => {
    if (k === 'p' || k === 'P' || k === 'Escape') setState(s => (s === 'play' ? 'paused' : s === 'paused' ? 'play' : s))
    else if ((k === 'Enter' || k === ' ') && (state === 'ready' || state === 'over')) start()
  })

  useLoop(state === 'play', dt => {
    const s = g.current, sh = s.ship, k = held.current, p = col.current!
    const left = k.has('ArrowLeft') || k.has('a') || k.has('A'), right = k.has('ArrowRight') || k.has('d') || k.has('D')
    const thrust = k.has('ArrowUp') || k.has('w') || k.has('W'), fire = k.has(' ')
    if (left) sh.a -= 4.2 * dt
    if (right) sh.a += 4.2 * dt
    if (thrust) { sh.vx += Math.cos(sh.a) * 260 * dt; sh.vy += Math.sin(sh.a) * 260 * dt
      if (Math.random() < 0.6) s.sparks.push({ x: sh.x - Math.cos(sh.a) * 12, y: sh.y - Math.sin(sh.a) * 12, vx: -Math.cos(sh.a) * 120 + (Math.random() - 0.5) * 40, vy: -Math.sin(sh.a) * 120 + (Math.random() - 0.5) * 40, life: 0.3, color: p.miss }) }
    const drag = Math.pow(0.55, dt); sh.vx *= drag; sh.vy *= drag
    sh.x = wrap(sh.x + sh.vx * dt, W); sh.y = wrap(sh.y + sh.vy * dt, H)
    sh.safe = Math.max(0, sh.safe - dt); sh.cool = Math.max(0, sh.cool - dt)
    if (fire && sh.cool === 0 && s.shots.length < 6) {
      s.shots.push({ x: sh.x + Math.cos(sh.a) * 14, y: sh.y + Math.sin(sh.a) * 14, vx: Math.cos(sh.a) * 520 + sh.vx, vy: Math.sin(sh.a) * 520 + sh.vy, life: 0.95 })
      sh.cool = 0.18
    }
    for (const b of s.shots) { b.x = wrap(b.x + b.vx * dt, W); b.y = wrap(b.y + b.vy * dt, H); b.life -= dt }
    for (const r of s.rocks) { r.x = wrap(r.x + r.vx * dt, W); r.y = wrap(r.y + r.vy * dt, H); r.a += r.spin * dt }
    for (const sp of s.sparks) { sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.life -= dt }
    s.sparks = s.sparks.filter(x => x.life > 0)

    /* shots break rocks: big into two middling, middling into two small, small into dust */
    const born: Rock[] = []
    for (const b of s.shots) {
      const hit = s.rocks.find(r => !r.size ? false : (b.x - r.x) ** 2 + (b.y - r.y) ** 2 < r.r * r.r)
      if (!hit || b.life <= 0) continue
      b.life = 0
      s.score += POINTS[hit.size]; setScore(s.score)
      burst(hit.x, hit.y, [p.sales, p.comms, p.accent][hit.hue], 10 + hit.size * 4)
      if (hit.size > 1) for (let i = 0; i < 2; i++) born.push(rock((hit.size - 1) as 1 | 2, hit.x, hit.y, 1 + s.wave * 0.06))
      hit.size = 0 as 1
    }
    s.rocks = [...s.rocks.filter(r => r.size), ...born]
    s.shots = s.shots.filter(b => b.life > 0)

    /* the ship against the rocks */
    if (sh.safe === 0 && s.rocks.some(r => (sh.x - r.x) ** 2 + (sh.y - r.y) ** 2 < (r.r + 9) ** 2)) {
      burst(sh.x, sh.y, p.text, 40)
      s.lives--; setLives(s.lives)
      if (s.lives <= 0) { setState('over'); submit(s.score); return }
      Object.assign(sh, { x: W / 2, y: H / 2, vx: 0, vy: 0, a: -Math.PI / 2, safe: 2.5 })
    }
    /* a cleared field: a short breather, then a bigger wave */
    if (!s.rocks.length) {
      s.next += dt
      if (s.next > 1.6) { s.wave++; setWave(s.wave); s.next = 0; s.rocks = Array.from({ length: 3 + s.wave }, () => rock(3, undefined, undefined, 1 + s.wave * 0.06)); sh.safe = 1.5 }
    }
  }, () => {
    const c = ctx(), p = col.current ?? (col.current = palette())
    if (!c) return
    const s = g.current
    c.fillStyle = p.bg; c.fillRect(0, 0, W, H)
    /* a few fixed stars */
    c.fillStyle = p.line
    for (let i = 0; i < 70; i++) c.fillRect((i * 137.5) % W, (i * 89.3) % H, i % 3 ? 1.5 : 2.5, i % 3 ? 1.5 : 2.5)
    for (const r of s.rocks) {
      const color = [p.sales, p.comms, p.accent][r.hue]
      c.save(); c.translate(r.x, r.y); c.rotate(r.a)
      c.beginPath()
      r.shape.forEach((m, i) => { const a = (i / r.shape.length) * Math.PI * 2; const x = Math.cos(a) * r.r * m, y = Math.sin(a) * r.r * m; i ? c.lineTo(x, y) : c.moveTo(x, y) })
      c.closePath()
      c.fillStyle = color + '22'; c.fill()
      c.strokeStyle = color; c.lineWidth = 2; c.stroke()
      c.restore()
    }
    c.fillStyle = p.miss
    for (const b of s.shots) { c.beginPath(); c.arc(b.x, b.y, 2.6, 0, Math.PI * 2); c.fill() }
    for (const sp of s.sparks) { c.globalAlpha = Math.max(0, sp.life * 1.6); c.fillStyle = sp.color; c.fillRect(sp.x - 1.5, sp.y - 1.5, 3, 3) }
    c.globalAlpha = 1
    const sh = s.ship
    if (state !== 'over' && (sh.safe === 0 || Math.floor(sh.safe * 8) % 2 === 0)) {
      c.save(); c.translate(sh.x, sh.y); c.rotate(sh.a)
      c.beginPath(); c.moveTo(15, 0); c.lineTo(-10, -9); c.lineTo(-5, 0); c.lineTo(-10, 9); c.closePath()
      c.fillStyle = p.primary; c.fill(); c.strokeStyle = p.text; c.lineWidth = 1.5; c.stroke()
      c.restore()
    }
  })

  return (
    <GameFrame title="Rock Drift" tagline="Break up the crystal field before it breaks you." score={score} best={best}
      extra={<><div className="gstat"><span>Wave</span><b>{wave}</b></div><div className="gstat"><span>Ships</span><b>{'▲'.repeat(Math.max(0, lives))}</b></div></>}
      actions={<button className="btn" onClick={start}>{state === 'play' ? 'Restart' : 'New game'}</button>}
      help={<>
        <p>{kbd('←')} {kbd('→')} turn, {kbd('↑')} thrust, {kbd('Space')} fire. {kbd('P')} pauses.</p>
        <ul><li>Big rocks split in two, then in two again.</li><li>Small rocks are worth the most: 100.</li><li>The edges wrap around: fly off one side, come back on the other.</li><li>Clear the field for a faster wave.</li></ul>
      </>}
      overlay={state === 'ready' ? <Overlay title="Rock Drift" text="Three ships. Endless waves." button="Launch" onGo={start} />
        : state === 'paused' ? <Overlay title="Paused" button="Carry on" onGo={() => setState('play')} />
        : state === 'over' ? <Overlay title="Out of ships" text={`Wave ${wave}, ${score} points${best !== null && score >= best && score > 0 ? ' - a new best!' : ''}`} button="Fly again" onGo={start} />
        : null}>
      <canvas ref={canvas} style={{ width: W, aspectRatio: `${W} / ${H}` }} aria-label="Rock Drift game" />
      <TouchPad buttons={[{ label: '⟲', key: 'ArrowLeft', hold: true }, { label: '⟳', key: 'ArrowRight', hold: true }, { label: 'Thrust', key: 'ArrowUp', hold: true, wide: true }, { label: 'Fire', key: ' ', hold: true, wide: true }]} />
    </GameFrame>
  )
}
