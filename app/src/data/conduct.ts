// Quasar · designed and built by Haze
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { timeKey } from './time'
import type { Warning } from '../domain/sales'

export interface SuspensionRow { id: string; person_id: string; from_date: string; to_date: string; reason: string; imposed_by: string | null; created_at: string }

/* What you may see: your own record, or everyone's with full floor access. */
export function useConduct() {
  return useQuery({
    queryKey: ['conduct'],
    queryFn: async () => {
      const [w, s] = await Promise.all([supabase.from('warnings').select('*'), supabase.from('suspensions').select('*')])
      if (w.error) throw w.error
      if (s.error) throw s.error
      return { warnings: w.data as Warning[], suspensions: s.data as SuspensionRow[] }
    },
  })
}
export function useConductAdmin() {
  const qc = useQueryClient()
  const refresh = () => Promise.all(['conduct', 'warnings'].map(k => qc.invalidateQueries({ queryKey: [k] })).concat(qc.invalidateQueries({ queryKey: timeKey })))
  const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message) }
  return {
    async warn(row: { id?: string; person_id: string; kind: 'verbal' | 'written'; level?: string; category?: string; violation_day?: string | null; hearing_day?: string | null; clause?: string; reason: string; issued_by: string }) { fail((await supabase.from('warnings').insert(row)).error); await refresh() },
    async suspend(row: { person_id: string; from_date: string; to_date: string; reason: string; imposed_by: string }) { fail((await supabase.from('suspensions').insert(row)).error); await refresh() },
    async removeWarning(id: string) { fail((await supabase.from('warnings').delete().eq('id', id)).error); await refresh() },
    async removeSuspension(id: string) { fail((await supabase.from('suspensions').delete().eq('id', id)).error); await refresh() },
  }
}
