// Quasar · designed and built by Haze
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useLive } from './realtime'
import { keysFor, type Desk, type DeskItem, type ItemStatus } from '../domain/floor'

export type { Desk, DeskItem, ItemStatus } from '../domain/floor'

export const desksKey = ['desks'] as const

/* Everyone sees who sits where; the equipment rows only reach whoever runs the floor and
   the person at that desk (the database decides). */
export function useDesks() {
  useLive(['desks', 'desk_items'], desksKey)
  return useQuery({
    queryKey: desksKey,
    queryFn: async (): Promise<Desk[]> => {
      const [d, i] = await Promise.all([
        supabase.from('desks').select('*').order('name'),
        supabase.from('desk_items').select('*'),
      ])
      if (d.error) throw d.error
      if (i.error) throw i.error
      return (d.data as Omit<Desk, 'items'>[]).map(x => ({ ...x, x: +x.x, y: +x.y, items: (i.data as DeskItem[]).filter(it => it.desk_id === x.id) }))
    },
  })
}

/** where somebody sits, by desk name(s) */
export function seatOf(desks: Desk[], pid: string) {
  return desks.filter(d => d.agent_id === pid).map(d => d.name).join(', ')
}

function fail(error: { message: string } | null) { if (error) throw new Error(error.message) }

/* Edits show at once; the cache is put right from the database if a write is refused. */
export function useDeskAdmin() {
  const qc = useQueryClient()
  const local = (fn: (list: Desk[]) => Desk[]) => qc.setQueryData<Desk[]>(desksKey, l => (l ? fn(l) : l))
  const refetch = () => qc.invalidateQueries({ queryKey: desksKey })
  const guard = async (p: PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await p
    if (error) { refetch(); fail(error) }
  }
  const patchItem = (d: Desk, k: string, patch: Partial<DeskItem>) =>
    local(l => l.map(x => x.id !== d.id ? x : {
      ...x, items: x.items.some(i => i.item === k)
        ? x.items.map(i => (i.item === k ? { ...i, ...patch } : i))
        : [...x.items, { desk_id: d.id, item: k, status: 'new', serial: '', ...patch }],
    }))

  return {
    setStatus(d: Desk, k: string, status: ItemStatus) {
      patchItem(d, k, { status })
      return guard(supabase.from('desk_items').upsert({ desk_id: d.id, item: k, status }, { onConflict: 'desk_id,item' }))
    },
    setSerial(d: Desk, k: string, serial: string) {
      patchItem(d, k, { serial })
      return guard(supabase.from('desk_items').upsert({ desk_id: d.id, item: k, serial }, { onConflict: 'desk_id,item' }))
    },
    allWorking(d: Desk) {
      const keys = keysFor(d)
      local(l => l.map(x => x.id !== d.id ? x : { ...x, items: keys.map(k => ({ desk_id: d.id, item: k, status: 'ok' as const, serial: x.items.find(i => i.item === k)?.serial ?? '' })) }))
      return guard(supabase.from('desk_items').upsert(keys.map(k => ({ desk_id: d.id, item: k, status: 'ok' })), { onConflict: 'desk_id,item' }))
    },
    update(d: Desk, patch: Partial<Pick<Desk, 'agent_id' | 'note' | 'x' | 'y'>>) {
      local(l => l.map(x => (x.id === d.id ? { ...x, ...patch } : x)))
      return guard(supabase.from('desks').update(patch).eq('id', d.id))
    },
    /** every desk back to unchecked: statuses, tags, agents and notes cleared; positions kept */
    async resetAll(desks: Desk[]) {
      fail((await supabase.from('desks').update({ agent_id: null, note: '' }).in('id', desks.map(d => d.id))).error)
      fail((await supabase.from('desk_items').delete().in('desk_id', desks.map(d => d.id))).error)
      fail((await supabase.from('desk_items').insert(desks.flatMap(d => keysFor(d).map(k => ({ desk_id: d.id, item: k }))))).error)
      refetch()
    },
  }
}
