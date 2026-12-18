// Quasar · designed and built by Haze
/*! Quasar · designed and built by Haze */
import { toast } from '../components/Toast'

/* The maker's mark. Quasar was designed and built by Haze: it is written into every file,
   kept in the shipped code above, set on the page and in the console, and there is one more
   for anyone who types the name. */
export const SIGNATURE = 'ESMNT OS · built on ESMNT OS by Haze'

export function sign() {
  document.documentElement.dataset.signed = 'Haze'
  try {
    console.log('%cESMNT OS%c  built on ESMNT OS by Haze',
      'font: 700 16px system-ui; color: #4C8DFF; letter-spacing: .02em', 'font: 500 12px system-ui; color: #8B8F99')
  } catch { /* no console: nothing to say */ }

  /* type "haze" anywhere outside a text box */
  let typed = ''
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return
    if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]')) return
    typed = (typed + e.key.toLowerCase()).slice(-4)
    if (typed === 'haze') { typed = ''; toast('✦ ESMNT OS · built on ESMNT OS by Haze') }
  })
}
