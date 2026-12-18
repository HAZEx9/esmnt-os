// Quasar · designed and built by Haze
import { useEffect, useId, useRef, useState, type KeyboardEvent as KE } from 'react'
import { ACCENTS, EXTRAS, FACES, FINISHES, HELMETS, LOOKS, MARKS, PLANETS, SKIES, SUITS, VISORS, astroFor, randomAstro, sameAstro, type Astro, type Choice } from '../domain/astronaut'
import { useAvatarOf, useSaveAvatar } from '../data/avatars'
import type { Crop } from '../lib/astro3d'
import { AstroArt, AstroStage } from './Avatar'
import { toast } from './Toast'
import '../styles/avatar.css'

/* The cat studio: a live 3D figure to spin on the left, the choices in four tabs on the
   right, each shown on the cat being made. Every change can be undone; nothing is saved
   until Save. Not a native dialog: the top layer would sit above the watermark. */
type Tab = 'looks' | 'suit' | 'head' | 'sky'
const TABS: { id: Tab; name: string; parts: (keyof Astro)[] }[] = [
  { id: 'looks', name: 'Looks', parts: [] },
  { id: 'suit', name: 'Fur', parts: ['suit', 'patch', 'finish', 'marks'] },
  { id: 'head', name: 'Face', parts: ['face', 'visor', 'helmet', 'extra'] },
  { id: 'sky', name: 'Sky', parts: ['sky', 'planet'] },
]

export function AvatarStudio({ id, name, onClose }: { id: string; name: string; onClose: () => void }) {
  const saved = useAvatarOf(id)
  const studio = useSaveAvatar()
  const uid = useId()
  const [hist, setHist] = useState<Astro[]>([saved])
  const [at, setAt] = useState(0)
  const a = hist[at]
  const [tab, setTab] = useState<Tab>('looks')
  const [busy, setBusy] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  const opts = useRef<HTMLDivElement>(null)
  const dirty = !sameAstro(a, saved)

  const put = (next: Astro) => {
    if (sameAstro(next, a)) return
    const h = [...hist.slice(0, at + 1), next].slice(-60)
    setHist(h); setAt(h.length - 1); setLeaving(false)
  }
  const set = (patch: Partial<Astro>) => put({ ...a, ...patch })
  const step = (d: number) => setAt(x => Math.min(hist.length - 1, Math.max(0, x + d)))
  const leave = () => { if (dirty && !leaving) setLeaving(true); else onClose() }

  /* Escape closes, and Tab stays inside; focus goes back where it came from */
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null
    card.current?.focus()
    return () => from?.focus?.()
  }, [])
  const keys = (e: KE) => {
    if (e.key === 'Escape') { e.stopPropagation(); leave(); return }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); step(e.shiftKey ? 1 : -1); return }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); step(1); return }
    if (e.key !== 'Tab' || !card.current) return
    const all = [...card.current.querySelectorAll<HTMLElement>('button:not(:disabled):not([tabindex="-1"]), canvas')]
    const first = all[0], last = all[all.length - 1], on = document.activeElement
    if (e.shiftKey && (on === first || on === card.current)) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && on === last) { e.preventDefault(); first.focus() }
  }
  const go = (t: Tab) => { setTab(t); opts.current?.scrollTo({ top: 0 }) }
  const tabKeys = (e: KE) => {
    const i = TABS.findIndex(t => t.id === tab), n = TABS.length
    const to = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (to < 0) return
    e.preventDefault(); go(TABS[to].id)
    document.getElementById(`${uid}t-${TABS[to].id}`)?.focus()
  }

  async function save() {
    setBusy(true)
    try {
      if (sameAstro(a, astroFor(id))) await studio.reset(); else await studio.save(a)
      toast('Cat saved'); onClose()
    } catch (e) { toast((e as Error).message); setBusy(false) }
  }
  const roll = () => put(randomAstro())
  const rollTab = () => {
    const r = randomAstro(), parts = TABS.find(t => t.id === tab)!.parts
    put({ ...a, ...Object.fromEntries(parts.map(k => [k, r[k]])) })
  }

  const swatches = (k: keyof Astro, label: string, list: { id: string; name: string }[], paint: (i: number) => string) => (
    <section role="group" aria-label={label}>
      <h3>{label}<small>{list.find(t => t.id === a[k])?.name}</small></h3>
      <div className="aswatches">
        {list.map((t, i) => <button key={t.id} className={`aswatch${a[k] === t.id ? ' on' : ''}`} style={{ background: paint(i) }} title={t.name} aria-label={t.name} aria-pressed={a[k] === t.id} onClick={() => set({ [k]: t.id })} />)}
      </div>
    </section>
  )
  const thumbs = (k: keyof Astro, label: string, list: Choice<string>[], crop: Crop) => (
    <section role="group" aria-label={label}>
      <h3>{label}</h3>
      <div className={`athumbs c-${crop}`}>
        {list.map(t => (
          <button key={t.id} className={`athumb${a[k] === t.id ? ' on' : ''}`} aria-pressed={a[k] === t.id} onClick={() => set({ [k]: t.id })}>
            <span className="apic"><AstroArt a={{ ...a, [k]: t.id } as Astro} crop={crop} /></span><small>{t.name}</small>
          </button>
        ))}
      </div>
    </section>
  )

  return (
    <div className="studio" role="dialog" aria-modal="true" aria-label="Your cat" onKeyDown={keys}>
      <div className="studioscrim" onClick={leave} />
      <div className="studiocard" ref={card} tabIndex={-1}>
        <div className="studioprev">
          <div className="studioscene"><AstroStage a={a} title={`${name}'s cat`} /><span className="spinhint" aria-hidden="true">Drag to spin</span></div>
          <div className="studiotools">
            <button className="atool" onClick={() => step(-1)} disabled={at === 0} aria-label="Undo" title="Undo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.500 5 4 9.500 8.500 14M4.500 9.500H14a5.500 5.500 0 0 1 0 11h-3.500" /></svg></button>
            <button className="atool" onClick={() => step(1)} disabled={at === hist.length - 1} aria-label="Redo" title="Redo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.500 5 20 9.500 15.500 14M19.500 9.500H10a5.500 5.500 0 0 0 0 11h3.500" /></svg></button>
            <button className="btn aroll" onClick={roll}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.500 7h3.200c5.300 0 5.300 10 10.600 10h3.200M3.500 17h3.200c1.800 0 3-1.200 3.900-2.700M13.400 9.700C14.300 8.200 15.500 7 17.300 7h3.200M18 4.500 20.500 7 18 9.500M18 14.500l2.500 2.500-2.500 2.500" /></svg>Surprise me</button>
          </div>
          <div className="studiosizes" aria-hidden="true">
            <span className="astro s64"><AstroArt a={a} /></span><span className="astro s34"><AstroArt a={a} /></span><span className="astro s24"><AstroArt a={a} /></span>
            <span className="asbubble"><b>{name}</b><small>How it looks in ESMNT OS</small></span>
          </div>
        </div>

        <div className="studiomain">
          <header className="studiohead">
            <h2>Your cat</h2>
            <button className="close" onClick={leave} aria-label="Close">✕</button>
          </header>
          <div className="studiotabs" role="tablist" aria-label="Parts" onKeyDown={tabKeys}>
            {TABS.map(t => <button key={t.id} id={`${uid}t-${t.id}`} role="tab" aria-selected={tab === t.id} aria-controls={`${uid}p`} tabIndex={tab === t.id ? 0 : -1} className={tab === t.id ? 'on' : ''} onClick={() => go(t.id)}>{t.name}</button>)}
          </div>
          <div className="studioopts" ref={opts} id={`${uid}p`} role="tabpanel" aria-labelledby={`${uid}t-${tab}`}>
            {tab === 'looks' && <>
              <p className="studiohint">Start from a look, then change any part of it.</p>
              <div className="alooks">
                {[{ name: 'Your original', a: astroFor(id) }, ...LOOKS].map(l => (
                  <button key={l.name} className={`athumb look${sameAstro(a, l.a) ? ' on' : ''}`} aria-pressed={sameAstro(a, l.a)} onClick={() => put(l.a)}>
                    <span className="apic"><AstroArt a={l.a} crop="body" /></span><small>{l.name}</small>
                  </button>
                ))}
              </div>
            </>}
            {tab === 'suit' && <>
              {swatches('suit', 'Fur colour', SUITS, i => SUITS[i].c)}
              {swatches('patch', 'Accent', ACCENTS, i => ACCENTS[i].id)}
              {thumbs('finish', 'Finish', FINISHES, 'body')}
              {thumbs('marks', 'Pattern', MARKS, 'body')}
            </>}
            {tab === 'head' && <>
              {thumbs('face', 'Face', FACES, 'face')}
              {swatches('visor', 'Eyes', VISORS, i => `linear-gradient(135deg, ${VISORS[i].a}, ${VISORS[i].b})`)}
              {thumbs('helmet', 'Head', HELMETS, 'head')}
              {thumbs('extra', 'On top', EXTRAS, 'head')}
            </>}
            {tab === 'sky' && <>
              {swatches('sky', 'Backdrop', SKIES, i => `linear-gradient(160deg, ${SKIES[i].glow}, ${SKIES[i].a} 45%, ${SKIES[i].b})`)}
              {thumbs('planet', 'Floating nearby', PLANETS, 'sky')}
            </>}
            {tab !== 'looks' && <button className="satbtn" onClick={rollTab}>Shuffle just this tab</button>}
          </div>
          <footer className="studiofoot">
            {leaving ? <>
              <span className="studioask" role="alert">Leave without saving?</span>
              <button className="btn ghost" onClick={() => setLeaving(false)}>Keep editing</button>
              <button className="btn ghost danger" onClick={onClose}>Discard</button>
            </> : <>
              <span className="studioask">{dirty ? 'Not saved yet' : ''}</span>
              <button className="btn ghost" onClick={leave}>Cancel</button>
              <button className="btn" onClick={save} disabled={!dirty || busy}>Save</button>
            </>}
          </footer>
        </div>
      </div>
    </div>
  )
}
