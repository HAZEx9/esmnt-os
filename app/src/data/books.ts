// Quasar · designed and built by Haze
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useLive } from './realtime'
import { filingsKey, useFilings, useWarnings } from './sales'
import { useTimeCtx, withDays, timeKey } from './time'
import { notify } from './notices'
import { optimistic } from '../lib/optimistic'
import type { AwayId, BreakId } from '../domain/constants'
import type { ClockDay, TimeCtx } from '../domain/time'
import type { FinLine, Filing, PayData, Withdrawal } from '../domain/pay'

const hm = (t: string | null) => (t ? t.slice(0, 5) : null)
const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message) }

export const baseKey = ['base-pay'] as const
export function useBasePay() {
  return useQuery({
    queryKey: baseKey,
    queryFn: async (): Promise<Record<string, number>> => {
      const { data, error } = await supabase.from('base_pay').select('*')
      if (error) throw error
      return Object.fromEntries((data ?? []).map(r => [r.person_id, Number(r.monthly_jod)]))
    },
  })
}

/** everything the pay engine needs besides time */
export function usePayData(): PayData | null {
  const base = useBasePay().data
  const filings = useFilings().data
  const warnings = useWarnings().data
  const { ctx } = useTimeCtx()
  if (!base || !filings || !warnings || !ctx) return null
  return { base, filings, warnings, fx: Number(ctx.settings.fx_jod_per_usd) }
}

/** every visible person's punches over a range — for the books, which add up the whole floor */
export function useFloorRange(from: string, to: string, enabled = true) {
  useLive(['clock_days', 'breaks'], ['floor-range', from, to], enabled)
  return useQuery({
    queryKey: ['floor-range', from, to],
    enabled,
    queryFn: async (): Promise<ClockDay[]> => {
      const [cd, br, aw] = await Promise.all([
        supabase.from('clock_days').select('*').gte('day', from).lte('day', to),
        supabase.from('breaks').select('*').gte('day', from).lte('day', to),
        supabase.from('away').select('*').gte('day', from).lte('day', to),
      ])
      for (const r of [cd, br, aw]) if (r.error) throw r.error
      const map = new Map<string, ClockDay>()
      for (const r of cd.data!) map.set(`${r.person_id}|${r.day}`, { person_id: r.person_id, day: r.day, clock_in: hm(r.clock_in), clock_out: hm(r.clock_out), manual_break: r.manual_break, breaks: {}, away: {} })
      for (const r of br.data!) { const e = map.get(`${r.person_id}|${r.day}`); if (e) e.breaks[r.kind as BreakId] = { used: r.used_min, since: hm(r.running_since) } }
      for (const r of aw.data!) { const e = map.get(`${r.person_id}|${r.day}`); if (e) e.away[r.kind as AwayId] = { used: r.used_min, since: hm(r.running_since) } }
      return [...map.values()]
    },
  })
}
export function useFloorCtx(from: string, to: string, enabled = true): TimeCtx | null {
  const { ctx } = useTimeCtx()
  const range = useFloorRange(from, to, enabled)
  if (!ctx || !range.data) return null
  return withDays(ctx, range.data)
}

/* ---- the company books ---- */
export const booksKey = ['books'] as const
export function useBooks(enabled = true) {
  return useQuery({
    queryKey: booksKey,
    enabled,
    queryFn: async () => {
      const [f, d, b] = await Promise.all([
        supabase.from('fin_lines').select('*').order('day', { ascending: false }),
        supabase.from('dividends').select('*'),
        supabase.from('bank_withdrawals').select('*').order('day', { ascending: false }),
      ])
      for (const r of [f, d, b]) if (r.error) throw r.error
      return {
        lines: (f.data as FinLine[]).map(l => ({ ...l, amount_jod: Number(l.amount_jod) })),
        divs: Object.fromEntries(d.data!.map(r => [r.period, Number(r.declared_jod)])) as Record<string, number>,
        bank: (b.data as Withdrawal[]).map(w => ({ ...w, amount_jod: Number(w.amount_jod) })),
      }
    },
  })
}

export function usePayAdmin() {
  const qc = useQueryClient()
  const refreshPay = () => Promise.all([qc.invalidateQueries({ queryKey: filingsKey }), qc.invalidateQueries({ queryKey: baseKey }), qc.invalidateQueries({ queryKey: timeKey })])
  const refreshBooks = () => qc.invalidateQueries({ queryKey: booksKey })
  return {
    async setBase(pid: string, jod: number, setBy: string) {
      fail((await supabase.from('base_pay').upsert({ person_id: pid, monthly_jod: jod })).error)
      await notify(pid, 'pay-base', `Your basic pay was set to ${jod.toFixed(2)} JOD`, `Set by ${setBy}.`, '/books/owed')
      await refreshPay()
    },
    /** one deal-based filing per person per month: re-filing replaces the earlier one */
    async file(row: { person_id: string; period: string; deals: number; rate_usd: number; amount_usd: number; label: string; status: 'pending' | 'approved'; filed_by: string }, replaceId?: string) {
      if (replaceId) fail((await supabase.from('commission_filings').delete().eq('id', replaceId)).error)
      fail((await supabase.from('commission_filings').insert({ ...row, decided_by: row.status === 'approved' ? row.filed_by : null, decided_at: row.status === 'approved' ? new Date().toISOString() : null })).error)
      await refreshPay()
    },
    async decide(id: string, status: 'approved' | 'rejected', by: string) {
      const now = new Date().toISOString()
      await optimistic<Filing[]>(qc, filingsKey, l => l.map(f => (f.id === id ? { ...f, status, decided_by: by, decided_at: now } : f)),
        async () => fail((await supabase.from('commission_filings').update({ status, decided_by: by, decided_at: now }).eq('id', id)).error),
        [baseKey, timeKey])
    },
    async withdraw(id: string) {
      await optimistic<Filing[]>(qc, filingsKey, l => l.filter(f => f.id !== id),
        async () => fail((await supabase.from('commission_filings').delete().eq('id', id)).error), [baseKey, timeKey])
    },
    async addLine(row: Omit<FinLine, 'id' | 'created_at'>) { fail((await supabase.from('fin_lines').insert(row)).error); await refreshBooks() },
    async removeLine(id: string) { fail((await supabase.from('fin_lines').delete().eq('id', id)).error); await refreshBooks() },
    async declare(period: string, jod: number) { fail((await supabase.from('dividends').upsert({ period, declared_jod: jod })).error); await refreshBooks() },
    async withdrawBank(row: { day: string; amount_jod: number; note: string; created_by: string }) { fail((await supabase.from('bank_withdrawals').insert(row)).error); await refreshBooks() },
    async undoBank(id: string) { fail((await supabase.from('bank_withdrawals').delete().eq('id', id)).error); await refreshBooks() },
  }
}
