// Quasar · designed and built by Haze
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useLive } from './realtime'
import { notify } from './time'
import { optimistic, tempId } from '../lib/optimistic'
import type { Deal, Warning } from '../domain/sales'
import type { DealType } from '../domain/constants'

export const dealsKey = ['deals'] as const

export function useDeals() {
  useLive(['deals'], dealsKey)
  return useQuery({
    queryKey: dealsKey,
    queryFn: async (): Promise<Deal[]> => {
      const { data, error } = await supabase.from('deals').select('*').order('created_at', { ascending: false })
      if (error) throw error
      return data as Deal[]
    },
  })
}

/** warnings you are allowed to see: your own, or everyone's with full floor access */
export function useWarnings() {
  return useQuery({
    queryKey: ['warnings'],
    queryFn: async (): Promise<Warning[]> => {
      const { data, error } = await supabase.from('warnings').select('*')
      if (error) throw error
      return data as Warning[]
    },
  })
}

export interface NewDeal { day: string; nth: number; deal_ref: string; client: string; title: string; type: DealType; fished_from: string | null; note: string; tags: string[]; gif: string }

export function usePostDeal() {
  const qc = useQueryClient()
  return async (pid: string, myName: string, d: NewDeal) => {
    /* the board moves the moment you post; a duplicate deal reference takes it back */
    await optimistic<Deal[]>(qc, dealsKey, l => [{ ...d, id: tempId(), person_id: pid, created_at: new Date().toISOString() }, ...l],
      async () => {
        const { error } = await supabase.from('deals').insert({ person_id: pid, ...d })
        if (error) {
          if (error.code === '23505') throw new Error(`Deal ${d.deal_ref} is already logged.`)
          throw new Error(error.message)
        }
      })
    const what = d.title || d.deal_ref
    if (d.fished_from) await notify(d.fished_from, 'close', `${myName} fished a deal from you`, `${what} - logged as a fish, so it is on their board.`, '/ops/plus')
    for (const t of d.tags) await notify(t, 'close', `${myName} tagged you on a close`, `${what} - deal ${d.nth} of their day`, '/ops/plus')
  }
}

export type { Filing } from '../domain/pay'
import type { Filing } from '../domain/pay'
export const filingsKey = ['filings'] as const
export function useFilings() {
  useLive(['commission_filings'], filingsKey)
  return useQuery({
    queryKey: filingsKey,
    queryFn: async (): Promise<Filing[]> => {
      const { data, error } = await supabase.from('commission_filings').select('*')
      if (error) throw error
      return (data as Filing[]).map(f => ({ ...f, rate_usd: +f.rate_usd, amount_usd: +f.amount_usd }))
    },
  })
}
