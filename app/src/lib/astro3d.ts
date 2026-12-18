// Quasar · designed and built by Haze
/* The 3D cat: a small smooth toy, our own model, made of simple rounded shapes. Two ways
   to see one: `shot` takes a still picture (every avatar in the app, and the choices in the
   studio) and `stage` runs a live one that can be spun. Loaded only when a picture is needed. */
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { SKIES, SUITS, VISORS, type Astro } from '../domain/astronaut'

export type Crop = 'avatar' | 'body' | 'face' | 'head' | 'sky'
const of = <X extends { id: string }>(l: X[], id: string) => l.find(x => x.id === id) ?? l[0]

/* shapes and paints are shared by every cat and kept: rebuilding a paint means compiling
   its shader again, which is most of the cost of a picture */
const paints = new Map<string, T.Material>()
const mat = <M extends T.Material>(k: string, make: () => M) => { let m = paints.get(k) as M | undefined; if (!m) paints.set(k, m = make()); return m }
const shapes = new Map<string, T.BufferGeometry>()
const geo = (k: string, make: () => T.BufferGeometry) => { let g = shapes.get(k); if (!g) shapes.set(k, g = make()); return g }
const ball = (r: number) => geo(`s${r}`, () => new T.SphereGeometry(r, 48, 32))
const pill = (r: number, l: number) => geo(`c${r},${l}`, () => new T.CapsuleGeometry(r, l, 12, 32))
const box = (w: number, h: number, d: number, r: number) => geo(`b${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 10, r))
const ring = (R: number, r: number, arc = Math.PI * 2) => geo(`t${R},${r},${arc}`, () => new T.TorusGeometry(R, r, 16, 64, arc))
const tube = (a: number, b: number, h: number) => geo(`y${a},${b},${h}`, () => new T.CylinderGeometry(a, b, h, 40))
const cone = (r: number, h: number) => geo(`n${r},${h}`, () => new T.ConeGeometry(r, h, 40))
function solid(k: string, s: () => T.Shape, depth = .06, bevel = .03) {
  return geo(`x${k},${depth},${bevel}`, () => { const g = new T.ExtrudeGeometry(s(), { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 20 }); g.center(); return g })
}
const starShape = () => { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .5 : 1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r) } s.closePath(); return s }
const heartShape = () => { const s = new T.Shape(); s.moveTo(0, -.9); s.bezierCurveTo(-1.5, .1, -.9, 1.15, 0, .45); s.bezierCurveTo(.9, 1.15, 1.5, .1, 0, -.9); return s }
const leafShape = () => { const s = new T.Shape(); s.moveTo(0, 0); s.bezierCurveTo(.1, .55, .6, .7, 1, .62); s.bezierCurveTo(.95, .15, .5, -.12, 0, 0); return s }

interface Built { root: T.Group; figure: T.Group; head: T.Group; wave: T.Group; blink: T.Object3D[]; buddy: T.Group }

export function build(a: Astro): Built {
  const fur = of(SUITS, a.suit).c, eyes = of(VISORS, a.visor)
  const FIN = { matte: { roughness: .7, metalness: 0, clearcoat: 0, sheen: .6, sheenRoughness: .5 }, gloss: { roughness: .22, metalness: 0, clearcoat: 1, clearcoatRoughness: .08 }, metal: { roughness: .28, metalness: .92, clearcoat: .3 },
    pearl: { roughness: .3, metalness: .1, clearcoat: 1, clearcoatRoughness: .2, iridescence: 1, iridescenceIOR: 1.6, sheen: .4 } }[a.finish]
  const paint = (c: string) => mat(`p${c}${a.finish}`, () => new T.MeshPhysicalMaterial({ color: c, ...FIN }))
  const plain = (c: string, roughness = .5, metalness = 0) => mat(`d${c},${roughness},${metalness}`, () => new T.MeshStandardMaterial({ color: c, roughness, metalness }))
  const lit = (c: string) => mat(`l${c}`, () => new T.MeshBasicMaterial({ color: c, toneMapped: false }))
  const add = (p: T.Object3D, g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o }
  const shade = (c: string, k: number) => '#' + new T.Color(c).lerp(new T.Color(k < 0 ? '#1A1410' : '#FFFFFF'), Math.abs(k)).getHexString()

  const body = paint(fur), accent = paint(a.patch)
  /* the lighter fur on the muzzle, chest and paws: white on a Socks cat */
  const light = paint(a.marks === 'duo' ? '#FBFAF7' : shade(fur, .45))
  const stripe = plain(shade(fur, -.42), .7)
  const ink = plain('#1B1D26', .35), pinkNose = plain('#F28AA0', .4), white = lit('#FFFFFF')
  const root = new T.Group(), figure = new T.Group(), head = new T.Group(), wave = new T.Group(), buddy = new T.Group()
  root.add(figure, buddy)

  /* a sitting body: chest, haunches, feet, tail */
  add(figure, pill(.5, .3), body, 0, -.38).scale.z = .9
  add(figure, ball(.34), light, 0, -.2, .28).scale.set(1, 1.15, .7)
  for (const s of [-1, 1]) {
    add(figure, ball(.33), body, s * .34, -.86, -.06).scale.set(.9, .85, 1.15)
    const foot = add(figure, ball(.17), a.marks === 'duo' ? light : body, s * .4, -1.1, .3); foot.scale.set(1, .7, 1.3)
  }
  const tail = new T.Group(); tail.position.set(0, -1, -.45); figure.add(tail)
  for (let i = 0; i < 9; i++) {
    const t = i / 8, x = Math.sin(t * 2.2) * .55, y = t * .95, z = -Math.sin(t * Math.PI) * .25
    add(tail, ball(.12 - t * .015), a.marks === 'stripes' && i % 2 ? stripe : (a.marks === 'duo' && i === 8 ? light : body), x, y, z)
  }
  if (a.marks === 'stripes') for (const s of [-1, 1]) for (const y of [-.25, -.45]) { const o = add(figure, pill(.05, .22), stripe, s * .47, y, -.05); o.rotation.z = s * .25; o.scale.z = .5 }

  /* front legs: the left one stands, the right one waves like a lucky cat */
  for (const s of [-1, 1]) {
    const leg = s > 0 ? wave : new T.Group()
    leg.position.set(s * .25, -.42, .3); figure.add(leg)
    leg.rotation.z = s > 0 ? 2.25 : 0
    add(leg, pill(.13, .42), body, 0, -.32)
    const paw = add(leg, ball(.16), a.marks === 'duo' ? light : body, 0, -.6, .04); paw.scale.set(1, .8, 1.1)
    if (s > 0) for (const x of [-.06, 0, .06]) add(leg, ball(.035), pinkNose, x, -.71, .1)
  }
  if (a.marks === 'belt') {
    const c = add(figure, ring(.4, .065), accent, 0, .14); c.rotation.x = Math.PI / 2
    add(figure, ball(.1), plain('#FFC531', .22, .85), 0, .06, .42)
  }

  /* the head: a soft round one, a wide chunky one, or one with big ears */
  head.position.y = .93; figure.add(head)
  const S = a.helmet === 'square' ? [1.22, .84, .95] : a.helmet === 'tall' ? [1.02, .95, .95] : [1.1, .92, .95]
  const R = .9
  add(head, ball(R), body).scale.set(S[0], S[1], S[2])
  /* where a point on the front of the face sits, so the features lie on the fur */
  const zAt = (x: number, y: number) => R * S[2] * Math.sqrt(Math.max(0, 1 - (x / (R * S[0])) ** 2 - (y / (R * S[1])) ** 2))
  const top = R * S[1]
  const earH = a.helmet === 'tall' ? .78 : .55, earX = R * S[0] * .55
  for (const s of [-1, 1]) {
    const e = add(head, cone(.3, earH), body, s * earX, top * .78 + earH * .3, -.05); e.rotation.z = -s * .38; e.scale.z = .55
    const i = add(head, cone(.18, earH * .68), plain(a.patch === '#FFFFFF' ? '#F6B8C6' : shade(a.patch, .35), .6), s * earX * 1.01, top * .78 + earH * .26, .07); i.rotation.z = -s * .38; i.scale.z = .4
  }
  if (a.marks === 'stripes') for (const x of [-.14, 0, .14]) { const o = add(head, pill(.04, .14 - Math.abs(x) * .3), stripe, x, top * .72, zAt(x, top * .72) - .01); o.scale.z = .5; o.rotation.x = -.7 }

  /* muzzle, nose and whiskers */
  const my = -.24, mz = zAt(0, my)
  for (const s of [-1, 1]) { const m = add(head, ball(.2), light, s * .15, my, mz - .1); m.scale.set(1, .82, .6) }
  if (a.marks === 'duo') add(head, ball(.22), light, 0, -.05, zAt(0, -.05) - .12).scale.set(.75, 1, .5)
  add(head, ball(.075), pinkNose, 0, my + .1, mz + .02).scale.set(1.25, .8, .7)
  for (const s of [-1, 1]) for (const k of [-1, 0, 1]) {
    const w = add(head, tube(.008, .008, .5), plain('#F7F7F9', .4), s * .48, my - .02 + k * .06, mz - .05)
    w.rotation.z = Math.PI / 2 + s * k * .16; w.rotation.y = -s * .25
  }

  /* the face */
  const blink: T.Object3D[] = []
  const E = .3, EY = .08
  const face = new T.Group(); head.add(face)
  const on = (o: T.Object3D, x: number, y: number, lift = .02) => { o.position.set(x, y, zAt(x, y) + lift); return o }
  const iris = mat(`i${eyes.id}`, () => new T.MeshPhysicalMaterial({ color: eyes.a, roughness: .15, clearcoat: 1 }))
  const eye = (x: number, big = false) => {
    const g = on(new T.Group(), x, EY, -.02); face.add(g)
    const r = big ? .19 : .15
    add(g, ball(r), iris).scale.set(1, big ? 1 : 1.08, .45)
    const p = add(g, big ? ball(.11) : pill(.045, .12), ink, 0, 0, .05); p.scale.z = .4
    add(g, ball(big ? .05 : .035), white, r * -.3, r * .35, .09).scale.z = .4
    if (big) add(g, ball(.025), white, r * .3, -r * .3, .09).scale.z = .4
    blink.push(g)
  }
  const arc = (x: number, y: number, R2: number, up: boolean, m: T.Material = ink) => {
    const o = on(add(face, geo(`arc${R2}`, () => new T.TorusGeometry(R2, .032, 12, 32, Math.PI)), m), x, y); o.scale.z = .4; if (!up) o.rotation.z = Math.PI
  }
  /* the little cat mouth under the nose */
  const mouth = () => { arc(-.065, my - .02, .065, false); arc(.065, my - .02, .065, false) }
  switch (a.face) {
    case 'mirror': eye(-E, true); eye(E, true); mouth(); break
    case 'smile': eye(-E); eye(E); mouth(); break
    case 'grin': arc(-E, EY - .03, .11, true); arc(E, EY - .03, .11, true); { const m = on(add(face, geo('grin', () => new T.CircleGeometry(.13, 40, Math.PI, Math.PI)), plain('#8E2B3E', .5)), 0, my - .03, .03); m.scale.y = .9 } break
    case 'wink': eye(-E); arc(E, EY, .1, true); mouth(); break
    case 'sleepy': arc(-E, EY + .02, .11, false); arc(E, EY + .02, .11, false); mouth(); break
    case 'wow': eye(-E, true); eye(E, true); { const o = on(add(face, ball(.06), plain('#8E2B3E', .5)), 0, my - .08); o.scale.z = .3 } break
    case 'love': for (const x of [-E, E]) { const o = on(add(face, solid('heart', heartShape, .1, .05), lit('#FF4D78')), x, EY); o.scale.set(.16, .16, .1) } mouth(); break
    case 'starry': for (const x of [-E, E]) { const o = on(add(face, solid('star', starShape, .1, .05), lit('#FFD34D')), x, EY); o.scale.set(.16, .16, .1) } mouth(); break
    case 'smirk': eye(-E); eye(E); { const o = on(add(face, pill(.028, .14), ink), .1, my - .06); o.rotation.z = -1.2; o.scale.z = .4 } break
    case 'cool': {
      const shades = mat('shades', () => new T.MeshPhysicalMaterial({ color: '#0C0E14', roughness: .08, clearcoat: 1, metalness: .3 }))
      for (const x of [-E, E]) { const o = on(add(face, box(.36, .22, .08, .06), shades), x, EY, .03); o.rotation.y = x * .5 }
      on(add(face, box(.2, .04, .04, .015), accent), 0, EY + .05, .02)
      mouth()
    } break
    default: break
  }

  /* on top */
  const steel = plain('#AEB6C8', .3, .7), hat = new T.Group(); hat.position.y = top; head.add(hat)
  switch (a.extra) {
    case 'antenna': add(hat, tube(.1, .14, .1), steel, 0, .01); add(hat, tube(.03, .03, .36), steel, 0, .2); add(hat, ball(.12), accent, 0, .42); break
    case 'beacon': { const c = add(hat, cone(.26, .55), accent, 0, .3); c.rotation.z = -.12; add(hat, ball(.08), plain('#FFFFFF', .6), -.035, .58); const b = add(hat, ring(.25, .04), plain('#FFFFFF', .6), 0, .04); b.rotation.x = Math.PI / 2 } break
    case 'fin': for (let i = 0; i < 3; i++) { const o = add(hat, cone(.09, .3 - Math.abs(i - 1) * .08), body, (i - 1) * .1, .1, .1); o.rotation.z = (1 - i) * .35 } break
    case 'phones': { const h = add(head, ring(1.06, .07, Math.PI), plain('#3A4056', .5), 0, .05); h.scale.set(R * S[0] / .98, (top + .12) / 1.06, 1); for (const s of [-1, 1]) add(head, box(.26, .5, .5, .12), accent, s * (R * S[0] + .08), 0) } break
    case 'ears': for (const s of [-1, 1]) { const o = add(hat, cone(.16, .3), accent, s * (earX + .2) * .6 + s * .14, -.02, .2); o.rotation.z = s * Math.PI / 2; o.scale.z = .5 } add(hat, ball(.08), accent, earX * .6 + .02, -.02, .2); break
    case 'crown': { const gold = plain('#FFC531', .22, .85); add(hat, geo('crown', () => new T.CylinderGeometry(.42, .38, .22, 48, 1, true)), mat('crown', () => Object.assign(gold.clone(), { side: T.DoubleSide })), 0, .04); const b = add(hat, ring(.4, .05), gold, 0, -.05); b.rotation.x = Math.PI / 2
      for (let i = 0; i < 6; i++) { const t = i * Math.PI / 3 + Math.PI / 6, x = Math.sin(t) * .41, z = Math.cos(t) * .41; add(hat, cone(.13, .24), gold, x, .24, z); add(hat, ball(.055), accent, x, .38, z) } } break
    case 'halo': { const h = add(hat, ring(.46, .06), lit('#FFE27A'), 0, .55); h.rotation.x = Math.PI / 2 - .25 } break
    case 'boppers': for (const s of [-1, 1]) { const t = add(hat, tube(.025, .025, .42), steel, s * .2, .2); t.rotation.z = -s * .25; const o = add(hat, solid('star', starShape, .3, .1), accent, s * .26, .46); o.scale.setScalar(.15) } break
    case 'sprout': { const leaf = plain('#5CC86B', .55); add(hat, tube(.03, .04, .28), leaf, 0, .1); for (const s of [-1, 1]) { const o = add(hat, solid('leaf', leafShape, .06, .05), leaf, s * .2, .33); o.scale.set(s * .42, .42, .42); } } break
    default: break
  }

  /* floating nearby */
  buddy.position.set(1.02, 2.05, -.9)
  const round = (c: string) => add(buddy, ball(.34), plain(c, .7))
  const spot = (c: string, x: number, y: number, z: number, r: number) => { const v = new T.Vector3(x, y, z).normalize().multiplyScalar(.34 - r * .62); add(buddy, ball(r), plain(c, .75), v.x, v.y, v.z) }
  switch (a.planet) {
    case 'ringed': { round(a.patch); const thread = plain(shade(a.patch, -.25), .8); for (let i = 0; i < 5; i++) { const r = add(buddy, ring(.335, .018), thread); r.rotation.set(i * .7, i * 1.1, i * .4) } const loose = add(buddy, tube(.015, .015, .5), thread, .3, -.38, 0); loose.rotation.z = .6 } break
    case 'moon': round('#D9DDE7'); spot('#B4BACB', -.3, .4, 1, .14); spot('#B4BACB', .6, -.2, 1, .1); spot('#B4BACB', -.5, -.6, 1, .09); break
    case 'earth': { const g = new T.Group(); g.rotation.z = .25; buddy.add(g); const f = plain('#3FA7D6', .35); add(g, ball(.3), f).scale.set(1.3, .75, .55); const t = add(g, cone(.2, .28), f, -.46, 0); t.rotation.z = Math.PI / 2; t.scale.z = .35
      add(g, ball(.05), ink, .24, .06, .14); add(g, ball(.018), white, .255, .075, .18) } break
    case 'mars': { round('#F0525B'); const b = add(buddy, ring(.34, .05), plain('#FFFFFF', .6)); b.rotation.set(1.1, .4, 0) } break
    case 'star': { const o = add(buddy, solid('star', starShape, .35, .18), plain('#FFCF4A', .35)); o.scale.setScalar(.34); o.rotation.z = -.15 } break
    case 'rocket': { const g = new T.Group(); g.rotation.z = -.6; g.scale.setScalar(.95); buddy.add(g); add(g, pill(.2, .34), plain('#F4F6FB', .35)); add(g, cone(.17, .26), accent, 0, .43); add(g, ball(.1), lit('#6FD2FF'), 0, .08, .14)
      for (const s of [-1, 1]) { const f = add(g, pill(.07, .14), accent, s * .22, -.24); f.rotation.z = s * -.4 } const fl = add(g, cone(.13, .34), lit('#FFB03B'), 0, -.5); fl.rotation.z = Math.PI } break
    case 'ufo': { buddy.rotation.z = .18; const d = add(buddy, ball(.42), plain('#B9C1D3', .3, .5)); d.scale.y = .32; add(buddy, ball(.22), mat('dome', () => new T.MeshPhysicalMaterial({ color: '#8EF3FF', roughness: .1, clearcoat: 1, transparent: true, opacity: .8 })), 0, .1); for (let i = 0; i < 6; i++) { const t = i * Math.PI / 3 + .5; add(buddy, ball(.045), lit(a.patch), Math.sin(t) * .34, -.07, Math.cos(t) * .34) } } break
    default: break
  }
  return { root, figure, head, wave, blink, buddy }
}

/* ---- camera, light and paper ---- */
function studioOf(canvas: HTMLCanvasElement) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true })
  gl.toneMapping = T.NeutralToneMapping; gl.toneMappingExposure = 1.05
  const scene = new T.Scene()
  const pm = new T.PMREMGenerator(gl)
  scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .55; pm.dispose()
  const key = new T.DirectionalLight('#FFFFFF', 1.7); key.position.set(-2.5, 4, 4)
  const rim = new T.DirectionalLight('#FFFFFF', 3); rim.position.set(3.2, 1.5, -2.5)
  scene.add(key, rim)
  const cam = new T.PerspectiveCamera(24, 1, .1, 60)
  return { gl, scene, rim, cam }
}
/* where to look, how tall a slice of the world to show, and how far round the figure is turned */
const VIEW: Record<Crop, { y: number; h: number; x?: number; turn: number }> = {
  avatar: { y: .8, h: 2.65, turn: -.22 }, body: { y: .5, h: 3.75, turn: -.3 }, face: { y: .93, h: 1.6, turn: 0 }, head: { y: 1.12, h: 2.75, turn: -.3 }, sky: { y: 2.05, h: 1.4, x: 1.02, turn: 0 },
}
function aim(cam: T.PerspectiveCamera, v: { y: number; h: number; x?: number }) {
  const d = v.h / 2 / Math.tan(T.MathUtils.degToRad(cam.fov / 2))
  cam.position.set(v.x ?? 0, v.y + d * .05, d); cam.lookAt(v.x ?? 0, v.y, 0); cam.updateProjectionMatrix()
}
const SIZE = 224
let shots: ReturnType<typeof studioOf> | null = null
/** one still picture, as a data URL */
export function shot(a: Astro, crop: Crop = 'avatar'): string {
  if (!shots) { shots = studioOf(document.createElement('canvas')); shots.gl.setPixelRatio(1); shots.gl.setSize(SIZE, SIZE, false) }
  const { gl, scene, rim, cam } = shots, sky = of(SKIES, a.sky), v = VIEW[crop], m = build(a)
  rim.color.set(sky.glow)
  m.figure.rotation.y = v.turn; m.figure.visible = crop !== 'sky'
  if (crop === 'face' || crop === 'head') m.buddy.visible = false
  aim(cam, v); scene.add(m.root)
  gl.render(scene, cam)
  scene.remove(m.root)
  const out = document.createElement('canvas'); out.width = out.height = SIZE
  const c = out.getContext('2d')!, g = c.createRadialGradient(SIZE / 2, SIZE * .38, 0, SIZE / 2, SIZE * .45, SIZE * .75)
  g.addColorStop(0, '#' + new T.Color(sky.a).lerpColors(new T.Color(sky.a), new T.Color(sky.glow), .4).getHexString()); g.addColorStop(.55, sky.a); g.addColorStop(1, sky.b)
  c.fillStyle = g; c.fillRect(0, 0, SIZE, SIZE); c.drawImage(gl.domElement, 0, 0)
  return out.toDataURL('image/webp', .88)
}

/** a live one: drag or arrow keys to spin, floating and waving on its own */
export function stage(canvas: HTMLCanvasElement) {
  const st = studioOf(canvas), { gl, scene, rim, cam } = st
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  let m: Built | null = null, yaw = -.3, vel = 0, drag = false, lastX = 0, hop = 0, raf = 0, idle = 0
  const clock = new T.Timer()
  const size = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1
    gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.setSize(w, h, false); cam.aspect = w / h
    aim(cam, { y: .5, h: Math.max(4.1, 3.5 / cam.aspect) })
  }
  const ro = new ResizeObserver(size); ro.observe(canvas); size()
  const down = (e: PointerEvent) => { drag = true; lastX = e.clientX; vel = 0; canvas.setPointerCapture(e.pointerId) }
  const move = (e: PointerEvent) => { if (!drag) return; vel = (e.clientX - lastX) * .011; yaw += vel; lastX = e.clientX; idle = 0 }
  const up = () => { drag = false }
  const key = (e: KeyboardEvent) => { const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (d) { e.preventDefault(); vel = d * .09; idle = 0 } }
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('keydown', key)
  const tick = () => {
    raf = requestAnimationFrame(tick)
    clock.update()
    const t = clock.getElapsed(), dt = Math.min(clock.getDelta(), .05)
    if (!m || document.hidden) return
    idle += dt
    if (!drag) { yaw += vel; vel *= Math.exp(-dt * 4); if (idle > 2.5) { const home = Math.round((yaw + .3) / (Math.PI * 2)) * Math.PI * 2 - .3; yaw += (home - yaw) * Math.min(1, dt * 2.2) } }
    hop = Math.max(0, hop - dt * 1.9)
    const bob = still ? 0 : Math.sin(t * 1.5) * .05
    m.figure.rotation.y = yaw + (still ? 0 : Math.sin(t * .7) * .1)
    m.figure.rotation.z = still ? 0 : Math.sin(t * .9) * .025
    m.figure.position.y = bob + Math.sin(hop * Math.PI) * .22
    const sq = still ? 0 : Math.sin(hop * Math.PI * 2) * .05; m.figure.scale.set(1 - sq, 1 + sq, 1 - sq)
    m.wave.rotation.z = 2.25 + (still ? 0 : Math.sin(t * 3.2) * .16 + hop * .25)
    m.head.rotation.z = still ? 0 : Math.sin(t * 1.1) * .035
    const b = !still && t % 4 < .14 ? .12 : 1; m.blink.forEach(o => { o.scale.y = b })
    m.buddy.position.y = 2.05 - bob; m.buddy.rotation.y = still ? 0 : Math.sin(t * .6) * .5
    gl.render(scene, cam)
  }
  return {
    show(a: Astro, jump = true) {
      if (m) scene.remove(m.root)
      m = build(a); rim.color.set(of(SKIES, a.sky).glow); scene.add(m.root)
      if (jump && !still) hop = 1
      if (!raf) tick()
    },
    stop() {
      cancelAnimationFrame(raf); ro.disconnect(); scene.environment?.dispose()
      /* lets go of this renderer's copies; the pictures' renderer makes its own again */
      shapes.forEach(g => g.dispose()); paints.forEach(p => p.dispose()); gl.dispose(); gl.forceContextLoss()
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up); canvas.removeEventListener('keydown', key)
    },
  }
}
