// Quasar · designed and built by Haze
import { useState } from 'react'
import { applyNavTone, applyTheme, readNavTone, readTheme, type NavTone, type Theme } from '../../lib/theme'
import { Icon } from '../../components/Icon'
import '../../styles/admin.css'

const TONES: { id: NavTone; name: string; hint: string }[] = [
  { id: 'colour', name: 'Colourful', hint: 'A tint of each group’s colour' },
  { id: 'subtle', name: 'Subtle', hint: 'A much fainter tint' },
  { id: 'plain', name: 'Plain', hint: 'White icons, no colour' },
]
/* three groups to show each style with */
const SAMPLE = [{ g: 'comms', icon: 'chat' }, { g: 'sales', icon: 'funnel' }, { g: 'hr', icon: 'people' }, { g: 'books', icon: 'coin' }]

/* Admin › Appearance: how Quasar looks on this device. Everyone else keeps their own choice. */
export function Appearance() {
  const [theme, setTheme] = useState<Theme>(readTheme())
  const [tone, setTone] = useState<NavTone>(readNavTone())
  const pickTheme = (t: Theme) => { applyTheme(t); setTheme(t) }
  const pickTone = (t: NavTone) => { applyNavTone(t); setTone(t) }
  return (
    <div className="page">
      <div className="page-head"><div><h1>Appearance</h1><p>How ESMNT OS looks on this device. Everyone else keeps their own choice.</p></div></div>

      <div className="card approw">
        <div className="apptext">
          <strong>Theme</strong>
          <p className="muted">Dark, or light - the same calm greys and one blue accent either way.</p>
        </div>
        <div role="radiogroup" aria-label="Theme" className="appbtns">
          {(['dark', 'light'] as Theme[]).map(t => (
            <button key={t} role="radio" aria-checked={theme === t} className={`btn${theme === t ? '' : ' ghost'}`} onClick={() => pickTheme(t)}>
              {t === 'dark' ? 'Dark' : 'Light'}
            </button>
          ))}
        </div>
      </div>

      <div className="card approw">
        <div className="apptext">
          <strong>Sidebar icons</strong>
          <p className="muted">How the group icons down the side are coloured.</p>
        </div>
        <div role="radiogroup" aria-label="Sidebar icons" className="tonepick">
          {TONES.map(t => (
            <button key={t.id} role="radio" aria-checked={tone === t.id} className={`tone t-${t.id}${tone === t.id ? ' on' : ''}`} onClick={() => pickTone(t.id)}>
              <span className="toneprev" aria-hidden="true">
                {SAMPLE.map(s => <span key={s.g} className={`gicon g-${s.g}`}><Icon name={s.icon} /></span>)}
              </span>
              <b>{t.name}</b><small>{t.hint}</small>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
