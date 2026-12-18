// Quasar · designed and built by Haze

/* The person file: what every file about a person (applicant, member of staff, sales lead)
   works out the same way. The country a phone number belongs to (from its dialling code, not
   the person's nationality), how long someone has sat in each status, and how to say a span
   of time in words. */

export interface Country { iso: string; name: string; dial: string }

/* dialling codes, longest first when matched; a + number is matched against these */
const COUNTRIES: Country[] = ([
  ['JO', 'Jordan', '962'], ['PS', 'Palestine', '970'], ['SA', 'Saudi Arabia', '966'], ['AE', 'United Arab Emirates', '971'],
  ['KW', 'Kuwait', '965'], ['QA', 'Qatar', '974'], ['BH', 'Bahrain', '973'], ['OM', 'Oman', '968'], ['IQ', 'Iraq', '964'],
  ['SY', 'Syria', '963'], ['LB', 'Lebanon', '961'], ['YE', 'Yemen', '967'], ['IL', 'Israel', '972'], ['EG', 'Egypt', '20'],
  ['SD', 'Sudan', '249'], ['LY', 'Libya', '218'], ['TN', 'Tunisia', '216'], ['DZ', 'Algeria', '213'], ['MA', 'Morocco', '212'],
  ['TR', 'Turkey', '90'], ['CY', 'Cyprus', '357'], ['GR', 'Greece', '30'], ['GB', 'United Kingdom', '44'], ['IE', 'Ireland', '353'],
  ['DE', 'Germany', '49'], ['FR', 'France', '33'], ['NL', 'Netherlands', '31'], ['BE', 'Belgium', '32'], ['ES', 'Spain', '34'],
  ['IT', 'Italy', '39'], ['CH', 'Switzerland', '41'], ['AT', 'Austria', '43'], ['SE', 'Sweden', '46'], ['NO', 'Norway', '47'],
  ['DK', 'Denmark', '45'], ['PL', 'Poland', '48'], ['RO', 'Romania', '40'], ['UA', 'Ukraine', '380'], ['RU', 'Russia', '7'],
  ['US', 'US or Canada', '1'], ['MX', 'Mexico', '52'], ['BR', 'Brazil', '55'], ['AU', 'Australia', '61'],
  ['IN', 'India', '91'], ['PK', 'Pakistan', '92'], ['PH', 'Philippines', '63'], ['CN', 'China', '86'], ['JP', 'Japan', '81'],
  ['KR', 'South Korea', '82'], ['ZA', 'South Africa', '27'], ['NG', 'Nigeria', '234'], ['KE', 'Kenya', '254'], ['ET', 'Ethiopia', '251'],
] as const).map(([iso, name, dial]) => ({ iso, name, dial }))
const BY_LENGTH = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length)
export const JORDAN = COUNTRIES[0]

/** the country a phone number dials into: from its + or 00 code, or Jordan for a local 07 mobile */
export function phoneCountry(phone: string | null | undefined): Country | null {
  if (!phone) return null
  let p = phone.replace(/[\s\-().]/g, '')
  if (p.startsWith('00')) p = `+${p.slice(2)}`
  if (p.startsWith('+')) {
    const digits = p.slice(1)
    return BY_LENGTH.find(c => digits.startsWith(c.dial)) ?? null
  }
  if (/^07\d{8}$/.test(p)) return JORDAN
  return null
}

/** a number written the way the photo shows it: +962 788138900 */
export function phoneDisplay(phone: string | null | undefined): string {
  if (!phone) return ''
  let p = phone.replace(/[\s\-().]/g, '')
  if (p.startsWith('00')) p = `+${p.slice(2)}`
  if (/^07\d{8}$/.test(p)) p = `+962${p.slice(1)}`
  const c = p.startsWith('+') ? phoneCountry(p) : null
  return c ? `+${c.dial} ${p.slice(1 + c.dial.length)}` : phone.trim()
}

/** a span of time in words: under a minute, 4 minutes, 3 hours, 2 days, 5 months */
export function spanWords(ms: number): string {
  const min = Math.floor(ms / 60000)
  const n = (v: number, unit: string) => `${v} ${unit}${v === 1 ? '' : 's'}`
  if (min < 1) return 'under a minute'
  if (min < 60) return n(min, 'minute')
  const h = Math.floor(min / 60)
  if (h < 24) return n(h, 'hour')
  const d = Math.floor(h / 24)
  if (d < 60) return n(d, 'day')
  const mo = Math.floor(d / 30.4)
  if (mo < 24) return n(mo, 'month')
  return n(Math.floor(d / 365), 'year')
}

/** one stretch in one status; `to` is null for the one they are in now */
export interface Span { label: string; tone?: string; from: string; to: string | null }

/** status changes (oldest first or newest first, any order) into stretches, the current one first */
export function spansFrom(start: { label: string; tone?: string; at: string }, changes: { label: string; tone?: string; at: string }[]): Span[] {
  const marks = [start, ...changes].sort((a, b) => a.at.localeCompare(b.at))
  return marks.map((m, i) => ({ label: m.label, tone: m.tone, from: m.at, to: marks[i + 1]?.at ?? null })).reverse()
}

/** a name in two parts, for the file's First name and Last name */
export function splitName(name: string): { first: string; last: string } {
  const parts = name.trim().split(/\s+/)
  return parts.length < 2 ? { first: parts[0] ?? '', last: '' } : { first: parts[0], last: parts.slice(1).join(' ') }
}
