// Quasar · designed and built by Haze
import { describe, expect, it } from 'vitest'
import { floorStats, inventoryCsv, keysFor, labelFor, nextStatus, sortTickets, stateOf, type Desk, type DeskItem, type Ticket } from './floor'

const desk = (id: string, items: Partial<Record<string, Partial<DeskItem>>> = {}, p: Partial<Desk> = {}): Desk => {
  const d: Desk = { id, name: id, x: 0, y: 0, profile: 'agent', agent_id: null, note: '', items: [], ...p }
  d.items = keysFor(d).map(k => ({ desk_id: id, item: k, status: 'ok', serial: '', ...items[k] }))
  return d
}

describe('the floor plan', () => {
  it('an office has one screen and reception no headset', () => {
    expect(keysFor({ profile: 'agent' })).toHaveLength(14)
    expect(keysFor({ profile: 'office' })).not.toContain('Monitor 2')
    expect(keysFor({ profile: 'reception' })).not.toContain('Headset')
    expect(labelFor({ profile: 'office' }, 'Monitor 1')).toBe('Monitor')
    expect(labelFor({ profile: 'agent' }, 'Monitor 1')).toBe('Monitor 1')
  })
  it('a status tap cycles through all four', () => {
    expect(['new', 'ok', 'miss', 'bad'].map(s => nextStatus(s as never))).toEqual(['ok', 'miss', 'bad', 'new'])
  })
  it('the worst item decides the desk', () => {
    expect(stateOf(desk('a'))).toBe('ok')
    expect(stateOf(desk('a', { Mouse: { status: 'new' } }))).toBe('new')
    expect(stateOf(desk('a', { Mouse: { status: 'new' }, Chair: { status: 'miss' } }))).toBe('miss')
    expect(stateOf(desk('a', { Chair: { status: 'miss' }, PC: { status: 'bad' } }))).toBe('bad')
  })
  it('an item with no row counts as unchecked', () => {
    expect(stateOf({ ...desk('a'), items: [] })).toBe('new')
  })
  it('adds the floor up', () => {
    const s = floorStats([desk('a', { Headset: { status: 'bad' }, PC: { serial: 'T1' } }, { agent_id: 'x' }), desk('b'), desk('c', { Mouse: { status: 'new' } })])
    expect(s.desks).toEqual({ ok: 1, miss: 0, bad: 1, new: 1 })
    expect(s.checked).toBe(2)
    expect(s.tagged).toBe(1)
    expect(s.unassigned).toBe(2)
    expect(s.worst).toBe('Headset')
    expect(s.attention.map(d => d.id)).toEqual(['a'])
  })
  it('exports a row per desk and leaves items a desk does not have blank', () => {
    const csv = inventoryCsv([desk('o', {}, { profile: 'office', agent_id: 'h', note: 'say "hi"' })], () => 'Hasan').split('\n')
    expect(csv).toHaveLength(2)
    expect(csv[1]).toContain('"Hasan","Working"')
    expect(csv[1]).toContain('"say ""hi"""')
    const head = csv[0].split(','), row = csv[1].split('","')
    expect(row[head.indexOf('"Monitor 2"')]).toBe('')
  })
  it('tickets: open, then in hand, then done, newest first', () => {
    const t = (id: string, status: Ticket['status'], at: string) => ({ id, status, created_at: at }) as Ticket
    expect(sortTickets([t('1', 'done', '3'), t('2', 'open', '1'), t('3', 'working', '2'), t('4', 'open', '2')]).map(x => x.id)).toEqual(['4', '2', '3', '1'])
  })
})
