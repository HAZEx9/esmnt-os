// Quasar · designed and built by Haze
/* Local calendar dates as "YYYY-MM-DD" and wall-clock times as "HH:MM". The floor is in
   one place, so nothing here carries a time zone. */
export const DAYNAME = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const MONTHNAME = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export const pad2 = (n: number) => (n < 10 ? '0' : '') + n
export const ymd = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
export const fromYmd = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const dowOf = (s: string) => fromYmd(s).getDay()
export const todayYmd = (now = new Date()) => ymd(now)
export const periodOf = (s: string) => s.slice(0, 7)
export const longDate = (s: string) => { const d = fromYmd(s); return `${DAYNAME[d.getDay()]} ${d.getDate()} ${MONTHNAME[d.getMonth()]} ${d.getFullYear()}` }
export const daysInMonth = (y: number, m: number) => new Date(y, m + 1, 0).getDate()
export function addDays(s: string, n: number) { const d = fromYmd(s); d.setDate(d.getDate() + n); return ymd(d) }
export function eachDate(from: string, to: string, fn: (d: string) => void) {
  for (let d = from; d <= to; d = addDays(d, 1)) fn(d)
}

export function toMin(s: string | null | undefined): number | null {
  if (!s) return null
  const [h, m] = s.split(':').map(Number)
  return h * 60 + m
}
export const minsNow = (now = new Date()) => now.getHours() * 60 + now.getMinutes()
export const nowHhmm = (now = new Date()) => `${pad2(now.getHours())}:${pad2(now.getMinutes())}`
export const hhmm = (min: number) => `${pad2(Math.floor(min / 60))}:${pad2(min % 60)}`
/** minutes from a start time to now, wrapping past midnight. A start a few minutes in the
    "future" is a clock that has not ticked yet (or a second device slightly ahead), not a
    stretch of almost a day, so it counts as nothing. */
export function since(start: string, now = new Date()) {
  let d = minsNow(now) - toMin(start)!
  if (d < 0) d = d > -30 ? 0 : d + 24 * 60
  return d
}
export function dur(min: number | null | undefined) {
  if (min == null) return '-'
  const sign = min < 0 ? '-' : ''
  const a = Math.abs(Math.round(min))
  return `${sign}${Math.floor(a / 60)}h ${pad2(a % 60)}m`
}

/** "just now", "5m ago", "3h ago", "2d ago", then the date */
export function whenText(iso: string, now = new Date()) {
  const ms = new Date(iso).getTime(), diff = now.getTime() - ms, day = 86_400_000
  if (diff < 60_000) return 'just now'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`
  if (diff < day) return `${Math.floor(diff / 3_600_000)}h ago`
  if (diff < 7 * day) return `${Math.floor(diff / day)}d ago`
  const d = new Date(ms)
  return `${d.getDate()} ${MONTHNAME[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`
}
