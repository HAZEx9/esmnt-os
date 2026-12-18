// Quasar · designed and built by Haze
/* Theme is per device: navy (Legacy) unless this device chose light. */
export type Theme = 'dark' | 'light'
const KEY = 'quasar:theme'

export function readTheme(): Theme {
  try { return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark' } catch { return 'dark' }
}
export function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = t
  try { localStorage.setItem(KEY, t) } catch { /* private mode: fine, it just won't stick */ }
}

/* How the sidebar's group icons are coloured, also per device: a tint of each group's colour
   (the default), a much fainter tint, or plain white. */
export type NavTone = 'colour' | 'subtle' | 'plain'
const TONE_KEY = 'quasar:navtone'
export function readNavTone(): NavTone {
  try { const v = localStorage.getItem(TONE_KEY); return v === 'subtle' || v === 'plain' ? v : 'colour' } catch { return 'colour' }
}
export function applyNavTone(t: NavTone) {
  document.documentElement.dataset.navtone = t
  try { localStorage.setItem(TONE_KEY, t) } catch { /* private mode: fine, it just won't stick */ }
}
