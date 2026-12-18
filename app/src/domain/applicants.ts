// Quasar · designed and built by Haze
/* The applicant file's rules, as plain functions: the hiring path, finding the same person
   applying twice, their age, and how complete their file is. */

export type Stage = 'new' | 'recruiter_review' | 'mgmt_review' | 'onboarding' | 'employed' | 'rejected'

/** the hiring path, in order; rejected sits off it and can happen at any point */
export const PATH: { id: Stage; name: string }[] = [
  { id: 'new', name: 'New application' },
  { id: 'recruiter_review', name: 'Recruiter review' },
  { id: 'mgmt_review', name: 'Mgmt review' },
  { id: 'onboarding', name: 'Onboarding' },
  { id: 'employed', name: 'Employed' },
]
export const STAGES: { id: Stage; name: string }[] = [...PATH, { id: 'rejected', name: 'Rejected' }]
export const stageName = (s: string) => STAGES.find(x => x.id === s)?.name ?? s

/** stage ids from before the applicant card, so an older row still lands on the path */
const OLD: Record<string, Stage> = { applied: 'new', screening: 'recruiter_review', interview: 'recruiter_review', offer: 'onboarding', hired: 'employed' }
export const toStage = (s: string): Stage => OLD[s] ?? (STAGES.some(x => x.id === s) ? s as Stage : 'new')

/** the stage after this one on the path, or null at the end (and once rejected) */
export function nextStage(s: Stage): Stage | null {
  const i = PATH.findIndex(x => x.id === s)
  return i >= 0 && i < PATH.length - 1 ? PATH[i + 1].id : null
}

/* Statuses inside each stage. PLACEHOLDERS: Black Oasis is sending the final list; until then
   these stand in, and the card says so wherever they appear. */
export const STATUSES_PENDING = true
export const STATUSES: Record<Stage, string[]> = {
  new: ['New applicant', 'Needs first interview'],
  recruiter_review: ['First interview booked', 'Needs second interview', 'Recording rejected'],
  mgmt_review: ['Waiting on management', 'Panel interview'],
  onboarding: ['Documents pending', 'Employee card issued'],
  employed: ['Hired'],
  rejected: ['Rejected', 'Withdrew', 'No show'],
}
export const defaultStatus = (s: Stage) => STATUSES[s][0]

/* ---------------------------------------------------------------- duplicates */
export interface Contactable { id: string; email: string | null; phone: string | null; national_id: string | null }
export type DupeField = 'email' | 'phone' | 'national_id'
export interface Dupe<T> { app: T; on: DupeField[] }

const normEmail = (e: string | null) => (e ?? '').trim().toLowerCase() || null
/** the last 9 digits: the same mobile written as 07…, +9627… or 009627… */
const normPhone = (p: string | null) => { const d = (p ?? '').replace(/\D/g, ''); return d.length >= 7 ? d.slice(-9) : null }
const normId = (n: string | null) => (n ?? '').replace(/\s/g, '') || null

/** every other application sharing this one's email, phone or national ID, and on which */
export function findDupes<T extends Contactable>(me: T, all: T[]): Dupe<T>[] {
  const mine = { email: normEmail(me.email), phone: normPhone(me.phone), national_id: normId(me.national_id) }
  const out: Dupe<T>[] = []
  for (const a of all) {
    if (a.id === me.id) continue
    const on: DupeField[] = []
    if (mine.email && normEmail(a.email) === mine.email) on.push('email')
    if (mine.phone && normPhone(a.phone) === mine.phone) on.push('phone')
    if (mine.national_id && normId(a.national_id) === mine.national_id) on.push('national_id')
    if (on.length) out.push({ app: a, on })
  }
  return out
}

/* ---------------------------------------------------------------- age */
/** whole years on the day given (today by default), or null with no date of birth */
export function ageOn(dob: string | null, on = new Date()): number | null {
  if (!dob) return null
  const [y, m, d] = dob.split('-').map(Number)
  let age = on.getFullYear() - y
  if (on.getMonth() + 1 < m || (on.getMonth() + 1 === m && on.getDate() < d)) age--
  return age
}
export const MIN_AGE = 18

/* ---------------------------------------------------------------- the file */
export interface FileParts { photo_path: string | null; resume_path: string | null; recording_path: string | null; national_id: string | null }
/** what a complete file has; the ring on the card counts them */
export function completeness(a: FileParts, firstInterviewScored: boolean) {
  const items = [
    { name: 'Photo', done: !!a.photo_path },
    { name: 'Resume', done: !!a.resume_path },
    { name: 'Recording', done: !!a.recording_path },
    { name: 'National ID', done: !!a.national_id?.trim() },
    { name: 'First interview scored', done: firstInterviewScored },
  ]
  return { items, done: items.filter(i => i.done).length, of: items.length }
}

/** the stages a file has passed through, in order, from its stage changes (oldest first) */
export function pathSoFar(events: { kind: string; to_stage: string | null; created_at: string }[]): Stage[] {
  const out: Stage[] = ['new']
  for (const e of [...events].sort((a, b) => a.created_at.localeCompare(b.created_at)))
    if (e.kind === 'stage' && e.to_stage) out.push(toStage(e.to_stage))
  return out
}
