// Quasar · designed and built by Haze
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useMe } from '../lib/auth'

/* Whoever is signed in has their name, email and the time written faintly across every screen,
   over the content and any open form, so a screenshot or a photo of the screen says whose it
   was and when. It takes no clicks and is hidden from screen readers. The text is a tiled SVG
   used as a mask over the theme's text colour, so it reads in light and dark alike. */
export function Watermark() {
  const me = useMe()
  const now = useMinute()
  /* the real (HR) name, not the alias: a leaked screenshot should name the person, not the role they play */
  const name = me.person?.real_name ?? me.person?.name ?? ''
  const email = me.session?.user.email ?? me.person?.email ?? ''
  const style = useMemo(() => {
    if (!name) return null
    const url = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(tile(name, email, stamp(now)))}")`
    return { WebkitMaskImage: url, maskImage: url } as CSSProperties
  }, [name, email, now])
  if (!me.session || !style) return null
  return <div className="watermark" style={style} aria-hidden="true" data-watermark />
}

/* the time, to the minute; re-renders the mark once a minute */
function useMinute() {
  const [t, setT] = useState(() => Math.floor(Date.now() / 60_000))
  useEffect(() => {
    const i = setInterval(() => setT(Math.floor(Date.now() / 60_000)), 15_000)
    return () => clearInterval(i)
  }, [])
  return t
}

const pad = (n: number) => String(n).padStart(2, '0')
function stamp(minute: number) {
  const d = new Date(minute * 60_000)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/* one tile, repeated across the screen: the mark twice, staggered, so no stretch of the screen is clear */
function tile(name: string, email: string, when: string) {
  const W = 460, H = 260
  const mark = (x: number, y: number) => `
    <g transform="translate(${x} ${y}) rotate(-24)">
      <text text-anchor="middle" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="20" font-weight="700">${esc(name)}</text>
      <text y="22" text-anchor="middle" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="12">${esc([email, when].filter(Boolean).join(' · '))}</text>
    </g>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${mark(W * 0.25, H * 0.3)}${mark(W * 0.75, H * 0.8)}</svg>`
}
