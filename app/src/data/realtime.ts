// Quasar · designed and built by Haze
import { useEffect, useId } from 'react'
import { useQueryClient, type QueryKey } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

/* Keep a query fresh: when anyone changes a row in one of these tables, refetch it.
   Each component gets its own channel — two on screen at once must not share one. */
export function useLive(tables: string[], key: QueryKey, enabled = true) {
  const qc = useQueryClient()
  const id = useId()
  const sig = tables.join(',') + JSON.stringify(key)
  useEffect(() => {
    if (!enabled) return
    const ch = supabase.channel(`live:${sig}:${id}:${Math.random().toString(36).slice(2, 8)}`)
    tables.forEach(t => ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => {
      qc.invalidateQueries({ queryKey: key })
    }))
    ch.subscribe()
    return () => { supabase.removeChannel(ch) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, enabled, id])
}
