// Quasar · designed and built by Haze
/* The floor plan: each desk's equipment checklist and what the floor adds up to. */

export type ItemStatus = 'new' | 'ok' | 'miss' | 'bad'
export type Profile = 'agent' | 'office' | 'reception'
export interface DeskItem { desk_id: string; item: string; status: ItemStatus; serial: string }
export interface Desk { id: string; name: string; x: number; y: number; profile: Profile; agent_id: string | null; note: string; items: DeskItem[] }

/** an agent desk has two screens; an office one, and reception has no headset */
export const ITEMS = ['PC', 'PC power', 'Monitor 1', 'Monitor 2', 'Screen 1 power', 'Screen 2 power', 'HDMI 1', 'HDMI 2',
  'Keyboard', 'Mouse', 'Mouse pad', 'Headset', 'LAN cable', 'Chair']
export const OFFICE_ITEMS = ['PC', 'PC power', 'Monitor 1', 'Screen 1 power', 'HDMI 1', 'Keyboard', 'Mouse', 'Mouse pad', 'Headset', 'LAN cable', 'Chair']
export const RECEPTION_ITEMS = OFFICE_ITEMS.filter(k => k !== 'Headset')
const SETS: Record<Profile, string[]> = { agent: ITEMS, office: OFFICE_ITEMS, reception: RECEPTION_ITEMS }

export const STATES: ItemStatus[] = ['new', 'ok', 'miss', 'bad']
export const LABEL: Record<ItemStatus, string> = { new: 'Not checked', ok: 'Working', miss: 'Missing', bad: 'Faulty' }

export const keysFor = (d: Pick<Desk, 'profile'>) => SETS[d.profile] ?? ITEMS
export const isSingle = (d: Pick<Desk, 'profile'>) => d.profile === 'office' || d.profile === 'reception'
export const nextStatus = (s: ItemStatus) => STATES[(STATES.indexOf(s) + 1) % STATES.length]

/** a single-screen desk calls its one monitor just "Monitor" */
export function labelFor(d: Pick<Desk, 'profile'>, k: string) {
  if (!isSingle(d)) return k
  return ({ 'Monitor 1': 'Monitor', 'HDMI 1': 'HDMI cable', 'Screen 1 power': 'Screen power' } as Record<string, string>)[k] ?? k
}

/** an item with no row yet has simply not been checked */
export function itemOf(d: Desk, k: string): DeskItem {
  return d.items.find(i => i.item === k) ?? { desk_id: d.id, item: k, status: 'new', serial: '' }
}

/** the worst thing on the desk decides its colour: faulty, then missing, then unchecked */
export function stateOf(d: Desk): ItemStatus {
  const v = keysFor(d).map(k => itemOf(d, k).status)
  if (v.includes('bad')) return 'bad'
  if (v.includes('miss')) return 'miss'
  if (v.includes('new')) return 'new'
  return 'ok'
}

export function tally(desks: Desk[]) {
  const c: Record<ItemStatus, number> = { ok: 0, miss: 0, bad: 0, new: 0 }
  desks.forEach(d => { c[stateOf(d)]++ })
  return c
}

export interface FloorStats {
  desks: Record<ItemStatus, number>
  per: Record<string, Record<ItemStatus, number> & { of: number }>
  total: number; checked: number; tagged: number; totalItems: number; unassigned: number
  attention: Desk[]
  worst: string | null
}
export function floorStats(desks: Desk[]): FloorStats {
  const per: FloorStats['per'] = {}
  ITEMS.forEach(k => { per[k] = { ok: 0, miss: 0, bad: 0, new: 0, of: 0 } })
  let checked = 0, tagged = 0, totalItems = 0, unassigned = 0
  const attention: Desk[] = []
  desks.forEach(d => {
    const st = stateOf(d)
    if (st !== 'new') checked++
    if (st === 'bad' || st === 'miss') attention.push(d)
    if (!d.agent_id) unassigned++
    keysFor(d).forEach(k => {
      const it = itemOf(d, k)
      per[k][it.status]++; per[k].of++; totalItems++
      if (it.serial) tagged++
    })
  })
  const worst = [...ITEMS].sort((a, b) => (per[b].bad * 2 + per[b].miss) - (per[a].bad * 2 + per[a].miss))[0]
  return {
    desks: tally(desks), per, total: desks.length, checked, tagged, totalItems, unassigned, attention,
    worst: per[worst].bad + per[worst].miss ? worst : null,
  }
}

/** the inventory as a spreadsheet: one row per desk, status and asset tag for each item */
export function inventoryCsv(desks: Desk[], nameOf: (id: string) => string) {
  const head = ['Desk', 'Agent', 'Overall']
  ITEMS.forEach(k => head.push(k, `${k} tag`))
  head.push('Notes')
  const rows = desks.map(d => {
    const r = [d.name, d.agent_id ? nameOf(d.agent_id) : '', LABEL[stateOf(d)]]
    ITEMS.forEach(k => {
      const has = keysFor(d).includes(k), it = itemOf(d, k)
      r.push(has ? LABEL[it.status] : '', has ? it.serial : '')
    })
    r.push(d.note)
    return r
  })
  return [head, ...rows].map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
}

/* ---- tickets ---- */
export type TicketStatus = 'open' | 'working' | 'done'
export const TK_STATES: Record<TicketStatus, string> = { open: 'open', working: 'in hand', done: 'done' }
export interface Ticket { id: string; created_by: string; desk_id: string | null; subject: string; body: string; priority: 'normal' | 'high'; status: TicketStatus; created_at: string; updated_at: string }

/** open first, then in hand, then done; newest first within each */
export function sortTickets(list: Ticket[]) {
  const rank: Record<TicketStatus, number> = { open: 0, working: 1, done: 2 }
  return [...list].sort((a, b) => rank[a.status] - rank[b.status] || b.created_at.localeCompare(a.created_at))
}
