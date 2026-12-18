// Quasar · designed and built by Haze
import { useEffect, useRef, useState } from 'react'
import '../styles/avatar.css'
import { SKIES, SUITS, VISORS, type Astro } from '../domain/astronaut'
import { useAvatarOf } from '../data/avatars'
import { useShot } from '../lib/astroShots'
import type { Crop, stage } from '../lib/astro3d'

/* a plain drawing, shown for the moment before the 3D picture and where 3D is not available */
function Flat({ a }: { a: Astro }) {
  const suit = SUITS.find(s => s.id === a.suit)!.c, sky = SKIES.find(s => s.id === a.sky)!, visor = VISORS.find(v => v.id === a.visor)!
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <rect x="-50" y="-50" width="200" height="200" fill={sky.a} />
      <ellipse cx="50" cy="96" rx="26" ry="24" fill={suit} />
      <path d="M22 40 L26 12 L44 28 Z M78 40 L74 12 L56 28 Z" fill={suit} /><path d="M27 32 L29 19 L38 28 Z M73 32 L71 19 L62 28 Z" fill={a.patch} />
      <ellipse cx="50" cy="48" rx="31" ry="27" fill={suit} />
      <g fill={visor.a}><ellipse cx="39" cy="46" rx="5" ry="6" /><ellipse cx="61" cy="46" rx="5" ry="6" /></g>
      <g fill="#1B1D26"><rect x="38" y="42" width="2" height="8" rx="1" /><rect x="60" y="42" width="2" height="8" rx="1" /></g>
      <path d="M47 56 h6 l-3 3 z" fill="#F28AA0" />
    </svg>
  )
}

/* A picture of a cat, filling whatever it is put in. */
export function AstroArt({ a, title, crop }: { a: Astro; title?: string; crop?: Crop }) {
  const url = useShot(a, crop)
  return url
    ? <img className="astroart" src={url} alt={title ?? ''} draggable={false} data-designer="Haze" />
    : <span className="astroart" role={title ? 'img' : undefined} aria-label={title} data-designer="Haze"><Flat a={a} /></span>
}

/* A live cat that can be spun. */
export function AstroStage({ a, title }: { a: Astro; title: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const live = useRef<ReturnType<typeof stage> | null>(null)
  const now = useRef(a)
  const [off, setOff] = useState(false)
  const sky = SKIES.find(s => s.id === a.sky)!
  useEffect(() => {
    let gone = false
    import('../lib/astro3d').then(m => {
      if (gone || !ref.current) return
      live.current = m.stage(ref.current); live.current.show(now.current, false)
    }).catch(() => { if (!gone) setOff(true) })
    return () => { gone = true; live.current?.stop(); live.current = null }
  }, [])
  useEffect(() => { now.current = a; live.current?.show(a) }, [a])
  return (
    <div className="astrostage" style={{ background: `radial-gradient(circle at 50% 40%, color-mix(in srgb, ${sky.glow} 40%, ${sky.a}) 0%, ${sky.a} 50%, ${sky.b} 105%)` }}>
      {off ? <Flat a={a} /> : <canvas ref={ref} tabIndex={0} role="img" aria-label={`${title}. Drag, or use the arrow keys, to turn it`} data-designer="Haze" />}
    </div>
  )
}

/** a person's cat, as saved or their own default */
export function Avatar({ id, name, size = 32, className = '' }: { id: string | null | undefined; name?: string; size?: number; className?: string }) {
  const a = useAvatarOf(id ?? 'nobody')
  return (
    <span className={`astro ${className}`} style={{ width: size, height: size }} title={name}>
      <AstroArt a={a} title={name ? `${name}'s cat` : undefined} />
    </span>
  )
}
