// Quasar · designed and built by Haze
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { toDbPatch, withAlias, type Person } from '../domain/people'
import { useLive } from './realtime'

export const peopleKey = ['people'] as const

export function usePeople(enabled = true) {
  useLive(['people'], peopleKey, enabled)
  return useQuery({
    queryKey: peopleKey,
    enabled,
    queryFn: async (): Promise<Person[]> => {
      const { data, error } = await supabase.from('people').select('*').order('name')
      if (error) throw error
      return (data as Person[]).map(withAlias).sort((a, b) => a.name.localeCompare(b.name))
    },
  })
}

export interface Shift { id: string; name: string; start_time: string; end_time: string; sort: number }
export function useShifts() {
  return useQuery({
    queryKey: ['shifts'],
    queryFn: async (): Promise<Shift[]> => {
      const { data, error } = await supabase.from('shifts').select('*').order('sort')
      if (error) throw error
      return (data as Shift[]).map(s => ({ ...s, start_time: s.start_time.slice(0, 5), end_time: s.end_time.slice(0, 5) }))
    },
  })
}

/* Edits apply on screen at once and roll back if the database refuses them. */
export function useUpdatePerson() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Person> }) => {
      const { error } = await supabase.from('people').update(toDbPatch(patch)).eq('id', id)
      if (error) throw error
    },
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: peopleKey })
      const prev = qc.getQueryData<Person[]>(peopleKey)
      qc.setQueryData<Person[]>(peopleKey, list => list?.map(p => (p.id === id ? withAlias({ ...p, ...patch, name: patch.real_name ?? p.real_name ?? p.name }) : p)))
      return { prev }
    },
    onError: (_e, _v, ctx) => { if (ctx?.prev) qc.setQueryData(peopleKey, ctx.prev) },
    onSettled: () => qc.invalidateQueries({ queryKey: peopleKey }),
  })
}

function slug(name: string) { return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'person' }

export function useAddPerson() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (name: string) => {
      const list = qc.getQueryData<Person[]>(peopleKey) ?? []
      let id = slug(name), i = 2
      while (list.some(p => p.id === id)) id = `${slug(name)}-${i++}`
      const { error } = await supabase.from('people').insert({ id, name, shift_id: 'a' })
      if (error) throw error
      return id
    },
    onSettled: () => qc.invalidateQueries({ queryKey: peopleKey }),
  })
}

/* Someone who leaves is kept on record: marked as left with the day and the reason. Their
   reports move up to their own manager and their desk is freed; their app login is removed
   by the caller (staff-admin). */
export function useMarkLeft() {
  const qc = useQueryClient()
  return async (p: Person, endDate: string, reason: string) => {
    const up = await supabase.from('people').update({ manager_id: p.manager_id }).eq('manager_id', p.id)
    if (up.error) throw new Error(up.error.message)
    const desk = await supabase.from('desks').update({ agent_id: null }).eq('agent_id', p.id)
    if (desk.error) throw new Error(desk.error.message)
    const { error } = await supabase.from('people').update({ status: 'left', end_date: endDate, left_reason: reason }).eq('id', p.id)
    if (error) throw new Error(error.message)
    await Promise.all([qc.invalidateQueries({ queryKey: peopleKey }), qc.invalidateQueries({ queryKey: ['desks'] })])
  }
}

/** back on the books: active again, the leaving date and reason cleared */
export function useRehire() {
  const qc = useQueryClient()
  return async (p: Person, startDate: string) => {
    const { error } = await supabase.from('people').update({ status: 'active', end_date: null, left_reason: '', start_date: startDate }).eq('id', p.id)
    if (error) throw new Error(error.message)
    await qc.invalidateQueries({ queryKey: peopleKey })
  }
}

/** a hired applicant becomes a person on the staff; returns their new id */
export function useHire() {
  const qc = useQueryClient()
  return async (row: { name: string; title: string; email: string | null; phone: string | null; start_date: string; shift_id: string; manager_id: string | null }) => {
    const list = qc.getQueryData<Person[]>(peopleKey) ?? []
    let id = slug(row.name), i = 2
    while (list.some(p => p.id === id)) id = `${slug(row.name)}-${i++}`
    const { error } = await supabase.from('people').insert({ id, ...row })
    if (error) throw new Error(error.message)
    await qc.invalidateQueries({ queryKey: peopleKey })
    return id
  }
}

/* Deleting someone outright (a record made by mistake) re-points their reports first.
   Anyone who actually worked here is marked as left instead (useMarkLeft). */
export function useRemovePerson() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (p: Person) => {
      const up = await supabase.from('people').update({ manager_id: p.manager_id }).eq('manager_id', p.id)
      if (up.error) throw up.error
      const del = await supabase.from('people').delete().eq('id', p.id)
      if (del.error) throw del.error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: peopleKey }),
  })
}

/* App logins, managed through the staff-admin function (supervisors and payroll). */
export function useLogins(enabled: boolean) {
  return useQuery({
    queryKey: ['logins'],
    enabled,
    queryFn: async (): Promise<Record<string, string>> => {
      const { data, error } = await supabase.functions.invoke('staff-admin', { body: { action: 'list' } })
      if (error) throw error
      return Object.fromEntries(((data?.logins ?? []) as { person_id: string; email: string }[]).map(l => [l.person_id, l.email]))
    },
  })
}
export async function staffAdmin(body: Record<string, string>) {
  const { data, error } = await supabase.functions.invoke('staff-admin', { body })
  if (error) {
    // the function answers refusals with { error }; surface that rather than "non-2xx"
    const ctx = (error as { context?: Response }).context
    let msg = error.message
    try { const j = await ctx?.json(); if (j?.error) msg = j.error } catch { /* keep the generic message */ }
    throw new Error(msg)
  }
  return data
}
