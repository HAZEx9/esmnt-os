// Quasar · designed and built by Haze
import { useEffect, useState } from 'react'

/* A phone: a touch screen no wider than 760px, or a phone's own browser on a small screen.
   A narrow desktop window is not a phone. Only the app can tell; a server cannot, so device
   rules are enforced here (see the user management migration). */
const QUERIES = ['(max-width: 760px)', '(pointer: coarse)', '(max-width: 900px)']
export function isPhone() {
  const [narrow, touch, small] = QUERIES.map(q => matchMedia(q).matches)
  return (narrow && touch) || (small && /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent))
}

/** isPhone, kept current as the window is resized or the device rotated */
export function usePhone() {
  const [phone, setPhone] = useState(isPhone)
  useEffect(() => {
    const lists = QUERIES.map(q => matchMedia(q))
    const on = () => setPhone(isPhone())
    lists.forEach(l => l.addEventListener('change', on))
    return () => lists.forEach(l => l.removeEventListener('change', on))
  }, [])
  return phone
}
