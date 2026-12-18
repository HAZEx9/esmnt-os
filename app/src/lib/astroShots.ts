// Quasar · designed and built by Haze
/* Pictures of cats. Each look is rendered once, one per frame so a page full of people
   never stutters, then kept: in memory, and in the browser for the round ones people see every
   day, so the 3D code is not even loaded next time. Where 3D is not available, the plain
   drawing in Avatar.tsx stays. */
import { useEffect, useState } from 'react'
import type { Astro } from '../domain/astronaut'
import type { Crop } from './astro3d'

const STORE = 'esmnt-cat-v1'   // raise the number when the model changes
const MAX_KEPT = 150, MAX_MEM = 600
const keyOf = (a: Astro, crop: Crop) => crop + '|' + [a.suit, a.visor, a.face, a.extra, a.sky, a.planet, a.patch, a.helmet, a.marks, a.finish].join()

let mem: Map<string, string> | null = null
function pics() {
  if (!mem) { try { mem = new Map(Object.entries(JSON.parse(localStorage.getItem(STORE) ?? '{}') as Record<string, string>)) } catch { mem = new Map() } }
  return mem
}
let saving: ReturnType<typeof setTimeout> | undefined
function saveSoon() {
  clearTimeout(saving)
  saving = setTimeout(() => {
    try { localStorage.setItem(STORE, JSON.stringify(Object.fromEntries([...pics()].filter(([k]) => k.startsWith('avatar|')).slice(-MAX_KEPT)))) } catch { /* storage full: they are drawn again next time */ }
  }, 1500)
}

const waiting = new Map<string, { a: Astro; crop: Crop; tell: Set<(url: string) => void> }>()
let running = false, broken = false
async function run() {
  if (running || broken) return
  running = true
  try {
    const { shot } = await import('./astro3d')
    while (waiting.size) {
      await new Promise(r => setTimeout(r))   // not a frame: a hidden tab has none
      const t0 = performance.now()
      /* a frame's worth at a time, newest first: what was just asked for is what is on screen */
      while (waiting.size && performance.now() - t0 < 10) {
        const [k, job] = [...waiting].pop()!
        waiting.delete(k)
        const url = shot(job.a, job.crop), p = pics()
        p.set(k, url); if (p.size > MAX_MEM) p.delete(p.keys().next().value!)
        if (job.crop === 'avatar') saveSoon()
        job.tell.forEach(f => f(url))
      }
    }
  } catch { broken = true; waiting.clear() }
  running = false
}

/** the picture of this astronaut, or the last one shown while a new one is made */
export function useShot(a: Astro, crop: Crop = 'avatar'): string | null {
  const k = keyOf(a, crop)
  const [url, setUrl] = useState<string | null>(() => pics().get(k) ?? null)
  useEffect(() => {
    const have = pics().get(k)
    if (have) { setUrl(have); return }
    if (broken) return
    const job = waiting.get(k) ?? { a, crop, tell: new Set() }
    job.tell.add(setUrl); waiting.set(k, job); void run()
    return () => { job.tell.delete(setUrl); if (!job.tell.size) waiting.delete(k) }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- k stands for a and crop
  }, [k])
  return url
}
