// Quasar · designed and built by Haze
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useMe } from '../lib/auth'
import { optimistic } from '../lib/optimistic'

/* Your quick links on Home: the pages you pinned, in your order. null until you change them,
   which means the defaults. */
const key = (pid: string) => ['home_pins', pid] as const
export const MAX_PINS = 12
export const DEFAULT_PINS = ['/ops/today', '/comms/chat', '/sales/pipeline', '/comms/requests', '/hr/leave', '/products/portfolio']

export function usePins() {
  const me = useMe()
  const pid = me.person?.id ?? ''
  const qc = useQueryClient()
  const q = useQuery({
    queryKey: key(pid),
    enabled: !!pid,
    queryFn: async (): Promise<string[] | null> => {
      const { data, error } = await supabase.from('home_pins').select('paths').eq('person_id', pid).maybeSingle()
      if (error) throw error
      return (data?.paths as string[] | undefined) ?? null
    },
  })
  async function save(paths: string[]) {
    const next = [...new Set(paths)].slice(0, MAX_PINS)
    await optimistic<string[] | null>(qc, key(pid), () => next, async () => {
      const { error } = await supabase.from('home_pins').upsert({ person_id: pid, paths: next, updated_at: new Date().toISOString() })
      if (error) throw new Error(error.message)
    })
  }
  return { pins: q.data, loading: q.isLoading, save }
}
