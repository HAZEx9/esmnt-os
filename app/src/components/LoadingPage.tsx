// Quasar · designed and built by Haze
import { useEffect, useState } from 'react'
import { useMe } from '../lib/auth'
import { BrandMark, EsmntOsLockup } from './Brand'

/* The full-screen loading page: the mark draws itself, then keeps going until it is done. */
export function LoadingPage({ gone = false }: { gone?: boolean }) {
  return (
    <div className={`loadpage${gone ? ' gone' : ''}`} role="status" aria-label="Loading ESMNT OS">
      <BrandMark play="load" /><EsmntOsLockup className="loadword" symbol={false} play="intro" />
    </div>
  )
}

const INTRO = 3100   // long enough for the whole logo to play: star, letters, OS and the light sweep
const FADE = 340

/* Shown once each time ESMNT OS opens, over the app while it loads underneath. */
export function Boot() {
  const { loading } = useMe()
  const [drawn, setDrawn] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [over, setOver] = useState(false)
  const leaving = drawn && !loading
  useEffect(() => { const t = setTimeout(() => setDrawn(true), INTRO); return () => clearTimeout(t) }, [])
  useEffect(() => {
    if (!leaving) return
    const t = setTimeout(() => setOver(true), FADE)
    return () => clearTimeout(t)
  }, [leaving])
  return over ? null : <LoadingPage gone={leaving} />
}
