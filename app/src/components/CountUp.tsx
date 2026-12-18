// Quasar · designed and built by Haze
import { useEffect, useRef, useState } from 'react'

/* A headline figure that counts to its value: from 0 the first time, and from the old value
   whenever it changes (another month, a new line). Formatted at every step, so it is always a
   real amount. Straight to the value for anyone who asked for less motion. */
export function CountUp({ value, format, ms = 700 }: { value: number; format: (n: number) => string; ms?: number }) {
  const [shown, setShown] = useState(reduced() ? value : 0)
  const from = useRef(shown)
  useEffect(() => {
    if (reduced()) { setShown(value); from.current = value; return }
    const start = performance.now(), a = from.current
    let raf = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms)
      const n = a + (value - a) * (1 - (1 - k) ** 3)          // ease-out cubic
      setShown(n); from.current = n
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value, ms])
  return <span className="num" aria-label={format(value)}>{format(shown)}</span>
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
