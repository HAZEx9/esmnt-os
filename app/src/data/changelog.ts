// Quasar · designed and built by Haze
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useMe } from '../lib/auth'
import { useLive } from './realtime'
import { optimistic, tempId } from '../lib/optimistic'

/* IT › Change log: one log per system IT looks after (the internal system and the websites),
   each a dated list of what changed. Everyone reads; whoever runs the floor writes. */

export type Kind = 'new' | 'improved' | 'fixed' | 'removed' | 'security'
export const KINDS: { id: Kind; name: string }[] = [
  { id: 'new', name: 'New' },
  { id: 'improved', name: 'Improved' },
  { id: 'fixed', name: 'Fixed' },
  { id: 'removed', name: 'Removed' },
  { id: 'security', name: 'Security' },
]
export const kindName = (k: Kind) => KINDS.find(x => x.id === k)?.name ?? k

export interface Changelog { id: string; name: string; url: string; sort: number }
export interface Entry {
  id: string; log_id: string; day: string; version: string; kind: Kind; title: string; body: string
  author: string | null; created_at: string
}

export const logsKey = ['changelogs'] as const
export const entriesKey = ['changelog-entries'] as const
const fail = (error: { message: string } | null) => { if (error) throw new Error(error.message) }

export function useChangelogs() {
  useLive(['changelogs'], logsKey)
  return useQuery({
    queryKey: logsKey,
    queryFn: async (): Promise<Changelog[]> => {
      const { data, error } = await supabase.from('changelogs').select('*').order('sort')
      if (error) throw error
      return data as Changelog[]
    },
  })
}

export function useEntries() {
  useLive(['changelog_entries'], entriesKey)
  return useQuery({
    queryKey: entriesKey,
    queryFn: async (): Promise<Entry[]> => {
      const { data, error } = await supabase.from('changelog_entries').select('*').order('day', { ascending: false })
      if (error) throw error
      return data as Entry[]
    },
  })
}

function slug(name: string) { return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'log' }

export function useChangelogAdmin() {
  const qc = useQueryClient()
  const me = useMe()
  const now = () => new Date().toISOString()
  return {
    async addEntry(row: Pick<Entry, 'log_id' | 'day' | 'version' | 'kind' | 'title' | 'body'>) {
      const full = { ...row, author: me.person?.id ?? null }
      await optimistic<Entry[]>(qc, entriesKey, l => [{ ...full, id: tempId(), created_at: now() }, ...l],
        async () => fail((await supabase.from('changelog_entries').insert(full)).error))
    },
    async updateEntry(id: string, patch: Partial<Pick<Entry, 'day' | 'version' | 'kind' | 'title' | 'body'>>) {
      await optimistic<Entry[]>(qc, entriesKey, l => l.map(e => (e.id === id ? { ...e, ...patch } : e)),
        async () => fail((await supabase.from('changelog_entries').update(patch).eq('id', id)).error))
    },
    async removeEntry(id: string) {
      await optimistic<Entry[]>(qc, entriesKey, l => l.filter(e => e.id !== id),
        async () => fail((await supabase.from('changelog_entries').delete().eq('id', id)).error))
    },
    /** a new log; returns its id */
    async addLog(name: string, url: string): Promise<string> {
      const list = qc.getQueryData<Changelog[]>(logsKey) ?? []
      let id = slug(name), i = 2
      while (list.some(l => l.id === id)) id = `${slug(name)}-${i++}`
      const row = { id, name, url, sort: Math.max(0, ...list.map(l => l.sort)) + 1 }
      await optimistic<Changelog[]>(qc, logsKey, l => [...l, row], async () => fail((await supabase.from('changelogs').insert(row)).error))
      return id
    },
    async updateLog(id: string, patch: Partial<Pick<Changelog, 'name' | 'url'>>) {
      await optimistic<Changelog[]>(qc, logsKey, l => l.map(x => (x.id === id ? { ...x, ...patch } : x)),
        async () => fail((await supabase.from('changelogs').update(patch).eq('id', id)).error))
    },
    /** the log and every entry in it */
    async removeLog(id: string) {
      await optimistic<Changelog[]>(qc, logsKey, l => l.filter(x => x.id !== id),
        async () => fail((await supabase.from('changelogs').delete().eq('id', id)).error), [entriesKey])
    },
  }
}
