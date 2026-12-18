// Quasar · designed and built by Haze
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useMe } from '../lib/auth'
import { useLive } from './realtime'
import { optimistic } from '../lib/optimistic'
import { astroFor, cleanAstro, type Astro } from '../domain/astronaut'

/* Everyone's cat. A handful of small rows, fetched once and shared by every avatar on
   screen; someone without a row gets their own default. */
interface Row { person_id: string; config: Astro; updated_at: string }
const key = ['avatars'] as const

export function useAvatars() {
  useLive(['avatars'], key)
  return useQuery({
    queryKey: key,
    staleTime: 60_000,
    queryFn: async (): Promise<Row[]> => {
      const { data, error } = await supabase.from('avatars').select('*')
      if (error) throw error
      return data as Row[]
    },
  })
}

export function useAvatarOf(id: string): Astro {
  const rows = useAvatars().data
  const row = rows?.find(r => r.person_id === id)
  return row ? cleanAstro(row.config, id) : astroFor(id)
}

export function useSaveAvatar() {
  const qc = useQueryClient()
  const me = useMe()
  const pid = me.person?.id ?? ''
  return {
    async save(config: Astro) {
      const row = { person_id: pid, config, updated_at: new Date().toISOString() }
      await optimistic<Row[]>(qc, key, l => [...l.filter(r => r.person_id !== pid), row], async () => {
        const { error } = await supabase.from('avatars').upsert(row)
        if (error) throw new Error(error.message)
      })
    },
    /** back to the cat you were given */
    async reset() {
      await optimistic<Row[]>(qc, key, l => l.filter(r => r.person_id !== pid), async () => {
        const { error } = await supabase.from('avatars').delete().eq('person_id', pid)
        if (error) throw new Error(error.message)
      })
    },
  }
}
