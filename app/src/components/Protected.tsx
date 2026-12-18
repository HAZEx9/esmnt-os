// Quasar · designed and built by Haze
import { useEffect, useMemo, useState, type ReactNode, type SyntheticEvent } from 'react'
import { useMe } from '../lib/auth'

/* Private conversations on a phone. A web page cannot stop the phone itself from taking a
   screenshot or recording the screen (only a native app can, and iOS not even then), so this
   does everything a page can:
   - no selecting, copying, cutting, dragging or long-press menus on what others wrote
     (your own typing in the box still works)
   - nothing to print
   - the viewer's name and the time written faintly across it, so a capture says who took it
   - blurred the moment the app leaves the screen (the app switcher, another app, a lock) */
export function Protected({ on, children, className = '' }: { on: boolean; children: ReactNode; className?: string }) {
  const me = useMe()
  const [veiled, setVeiled] = useState(false)

  useEffect(() => {
    if (!on) return
    const hide = () => setVeiled(true)
    const check = () => setVeiled(document.visibilityState !== 'visible')
    const key = (e: KeyboardEvent) => { if (e.key === 'PrintScreen') { hide(); navigator.clipboard?.writeText('').catch(() => {}) } }
    document.addEventListener('visibilitychange', check)
    window.addEventListener('blur', hide)
    window.addEventListener('focus', check)
    window.addEventListener('pagehide', hide)
    window.addEventListener('beforeprint', hide)
    window.addEventListener('keyup', key)
    return () => {
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('blur', hide)
      window.removeEventListener('focus', check)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('beforeprint', hide)
      window.removeEventListener('keyup', key)
    }
  }, [on])

  /* the watermark: a tile of the viewer's name and today's date, repeated at an angle */
  const mark = useMemo(() => {
    if (!on) return ''
    const label = `${me.person?.name ?? ''} · ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`
      .replace(/[<>&"']/g, '')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="150"><text x="10" y="90" transform="rotate(-24 130 75)" font-family="sans-serif" font-size="13" fill="rgba(128,128,128,0.16)">${label}</text></svg>`
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
  }, [on, me.person?.name])

  if (!on) return <>{children}</>
  /* your own typing stays yours to copy and paste; everything else is blocked */
  const block = (e: SyntheticEvent) => {
    const t = e.target as HTMLElement
    if (t.closest('textarea, input')) return
    e.preventDefault()
  }
  return (
    <div className={`secure${veiled ? ' veiled' : ''} ${className}`} onCopy={block} onCut={block} onContextMenu={block} onDragStart={block}
      onPointerDown={() => veiled && setVeiled(false)}>
      <div className="securebody">{children}</div>
      <div className="watermark" aria-hidden="true" style={{ backgroundImage: mark }} />
      {veiled && <button className="veil" onClick={() => setVeiled(false)}>Hidden while ESMNT OS is not on screen. Tap to show.</button>}
    </div>
  )
}
