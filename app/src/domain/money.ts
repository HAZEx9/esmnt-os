// Quasar · designed and built by Haze
import { CUR, CUR_COMM } from './constants'

const amount = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/* 20,600.00 JOD - grouped so a large figure reads at a glance. */
export function money(n: number, cur: string = CUR) {
  return `${amount.format(Math.round((+n || 0) * 100) / 100)} ${cur}`
}
export const usd = (n: number) => money(n, CUR_COMM)
export const pct = (f: number) => `${Math.round(f * 1000) / 10}%`
