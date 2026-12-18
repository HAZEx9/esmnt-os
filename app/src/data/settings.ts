// Quasar · designed and built by Haze
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useLive } from './realtime'
import type { Settings } from '../domain/time'
import { timeKey } from './time'

export const settingsKey = ['settings'] as const

/* The company-wide rules: grace period, lateness penalty, dollar rate, hidden groups. */
export function useSettings() {
  useLive(['settings'], settingsKey)
  return useQuery({
    queryKey: settingsKey,
    queryFn: async (): Promise<Settings> => {
      const { data, error } = await supabase.from('settings').select('*').single()
      if (error) throw error
      return data as Settings
    },
  })
}

function fail(error: { message: string } | null) { if (error) throw new Error(error.message) }

export function useSettingsAdmin() {
  const qc = useQueryClient()
  const refresh = () => Promise.all([
    qc.invalidateQueries({ queryKey: settingsKey }),
    qc.invalidateQueries({ queryKey: timeKey }),      /* lateness and pay read the same row */
    qc.invalidateQueries({ queryKey: ['shifts'] }),
  ])
  return {
    async set(patch: Partial<Settings>) {
      qc.setQueryData<Settings>(settingsKey, s => (s ? { ...s, ...patch } : s))
      const { error } = await supabase.from('settings').update(patch).eq('id', true)
      await refresh(); fail(error)
    },
    async setShift(id: string, patch: { name?: string; start_time?: string; end_time?: string }) {
      const { error } = await supabase.from('shifts').update(patch).eq('id', id)
      await refresh(); fail(error)
    },
  }
}
