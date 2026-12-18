// Quasar · designed and built by Haze
import { useEffect, useState } from 'react'
import { isImageBadge } from '../domain/badges'

/* The pop on a close: a big +n, who, and the streak, with a rising chime that climbs with
   the day's count. The chime is synthesised, so it costs nothing and works offline; muted
   is remembered per browser. */
const MUTE = 'quasar:mute'
export const isMuted = () => { try { return localStorage.getItem(MUTE) === '1' } catch { return false } }
export const setMuted = (v: boolean) => { try { localStorage.setItem(MUTE, v ? '1' : '0') } catch { /* fine */ } }

let audio: AudioContext | null = null
function ctxAudio() {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  audio ??= new AC()
  if (audio.state === 'suspended') audio.resume()
  return audio
}
/** a short synthesised phrase; nothing is shipped as a file */
export interface Note { f: number; at?: number; len?: number; to?: number; type?: OscillatorType }
export function blip(notes: Note[], vol = 0.13) {
  if (isMuted()) return
  try {
    const a = ctxAudio(); if (!a) return
    const t0 = a.currentTime, master = a.createGain(); master.gain.value = vol; master.connect(a.destination)
    for (const n of notes) {
      const t = t0 + (n.at ?? 0), len = n.len ?? 0.12, o = a.createOscillator(), g = a.createGain()
      o.type = n.type ?? 'triangle'; o.frequency.setValueAtTime(n.f, t)
      if (n.to) o.frequency.exponentialRampToValueAtTime(n.to, t + len)
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + len)
      o.connect(g); g.connect(master); o.start(t); o.stop(t + len + 0.02)
    }
  } catch { /* no sound is fine */ }
}
export function ding(nth = 1) {
  if (isMuted()) return
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    audio ??= new AC()
    if (audio.state === 'suspended') audio.resume()
    const t0 = audio.currentTime, lift = Math.min(7, Math.max(0, nth - 1)) * 1.2
    const master = audio.createGain(); master.gain.value = 0.14; master.connect(audio.destination)
    ;[0, 4, 7, 12].map(s => 523.25 * 2 ** ((s + lift) / 12)).forEach((f, i) => {
      const t = t0 + i * 0.075, o = audio!.createOscillator(), g = audio!.createGain()
      o.type = 'triangle'; o.frequency.setValueAtTime(f, t)
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.42)
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.45)
    })
    if (nth >= 5) {                       // a little shimmer once they are flying
      const o = audio.createOscillator(), g = audio.createGain()
      o.type = 'sine'; o.frequency.setValueAtTime(1568, t0 + 0.26); o.frequency.exponentialRampToValueAtTime(2637, t0 + 0.52)
      g.gain.setValueAtTime(0, t0 + 0.26); g.gain.linearRampToValueAtTime(0.5, t0 + 0.3); g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.6)
      o.connect(g); g.connect(master); o.start(t0 + 0.26); o.stop(t0 + 0.62)
    }
  } catch { /* no sound is fine */ }
}

export interface Pop { n: number; who: string; line: string; badge: string; gif?: string }
let show: ((p: Pop) => void) | null = null
export function celebrate(p: Pop) { ding(p.n); show?.(p) }

export function CelebrateHost() {
  const [p, setP] = useState<Pop | null>(null)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    show = x => { setP(x); clearTimeout(t); t = setTimeout(() => setP(null), 2600) }
    return () => { show = null; clearTimeout(t) }
  }, [])
  if (!p) return null
  return (
    <div className="pop" aria-live="polite" onClick={() => setP(null)}>
      <div className="popcard">
        <div className={`popimg${p.gif ? ' gif' : ''}`}>
          {p.gif ? <img alt="" src={p.gif} /> : isImageBadge(p.badge) ? <img alt="" src={p.badge} /> : p.badge}
        </div>
        <div className="popn">+{p.n}</div>
        <div className="popwho">{p.who}</div>
        <div className="popstreak">{p.line}</div>
      </div>
    </div>
  )
}
