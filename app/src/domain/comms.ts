// Quasar · designed and built by Haze
import type { Person } from './people'

/* Chat channels are keys: 'global' for everyone (no one can leave it), 'team:<lead>' for a
   lead and the people who report to them, 'group:<id>' for a group someone started, and
   'dm:<a>:<b>' with the two ids sorted, so a pair has one channel. */
export type ChannelKind = 'global' | 'team' | 'group' | 'dm'
export interface Channel { key: string; kind: ChannelKind; name: string; /** the other person, for a direct chat */ with?: string }
export interface Group { id: string; name: string; members: string[]; created_by: string | null; created_at: string }

export const GLOBAL = 'global'
export const GLOBAL_CHANNEL: Channel = { key: GLOBAL, kind: 'global', name: 'Global' }
export const teamKey = (lead: string) => `team:${lead}`
export const groupKey = (id: string) => `group:${id}`
export const dmKey = (a: string, b: string) => `dm:${[a, b].sort().join(':')}`
export const kindOf = (key: string): ChannelKind =>
  key === GLOBAL ? 'global' : key.startsWith('team:') ? 'team' : key.startsWith('group:') ? 'group' : 'dm'
/** the other person in a direct chat */
export const otherIn = (key: string, me: string) => key.slice(3).split(':').find(x => x !== me) ?? me

/** the team chats someone is in: their own team if they lead one, their lead's team, and
    (for whoever runs the floor) every team */
export function teamChannels(people: Person[], me: string, seeAllTeams: boolean): Channel[] {
  const name = (id: string) => people.find(p => p.id === id)?.name ?? id
  const first = (id: string) => name(id).split(' ')[0]
  const leads = new Set(people.map(p => p.manager_id).filter((x): x is string => !!x))
  const mine = people.find(p => p.id === me)
  const teams = new Set<string>()
  if (leads.has(me)) teams.add(me)
  if (mine?.manager_id) teams.add(mine.manager_id)
  if (seeAllTeams) leads.forEach(l => teams.add(l))
  return [...teams].sort((a, b) => (a === me ? -1 : b === me ? 1 : name(a).localeCompare(name(b))))
    .map(l => ({ key: teamKey(l), kind: 'team' as const, name: l === me ? 'My team' : `${first(l)}'s team` }))
}

export const DEPTS = [
  { id: 'management', name: 'Management', hint: 'Pay, schedule, a complaint, anything for the people running the floor' },
  { id: 'it', name: 'IT', hint: 'Your computer, headset, logins, the dialler' },
  { id: 'hr', name: 'HR', hint: 'Contracts, leave questions, letters, personal details' },
  { id: 'payroll', name: 'Payroll', hint: 'A payslip, commission, a deduction' },
  { id: 'operations', name: 'Operations', hint: 'Shifts, breaks, the floor, supplies' },
] as const
export type Dept = (typeof DEPTS)[number]['id']
export type ReqStatus = 'open' | 'working' | 'done'
export const REQ_STATES: Record<ReqStatus, string> = { open: 'Open', working: 'In hand', done: 'Done' }
