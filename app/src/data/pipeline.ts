// Quasar · designed and built by Haze
import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useMe } from '../lib/auth'
import { useLive } from './realtime'
import { optimistic, tempId } from '../lib/optimistic'
import { notify } from './notices'
import type { Debt, Program, Qualification } from '../domain/debt'

/* Sales: pipelines of stages and statuses, records moving through them, custom fields, saved
   views, follow-ups and each record's activity. The database decides who sees which pipeline
   (supabase/migrations/20261028120000_sales_pipeline.sql); the screens follow what it returns. */

export interface Pipeline { id: string; name: string; color: string; sort: number; active: boolean; visibility: 'everyone' | 'chosen'; viewers: string[]
  /** the product this pipeline sells; null for the ESMNT pipeline and older ones */
  product_id?: string | null }
export interface Stage { id: string; pipeline_id: string; name: string; color: string; sort: number; active: boolean; outcome: 'won' | 'lost' | null }
export interface Status { id: string; stage_id: string; name: string; sort: number; active: boolean }
export type FieldType = 'text' | 'number' | 'date' | 'select'
export interface Field { id: string; pipeline_id: string | null; label: string; type: FieldType; options: string[]; sort: number; active: boolean }
export interface SalesRecord {
  id: string; pipeline_id: string; stage_id: string; status_id: string | null
  name: string; company: string; phone: string; email: string; source: string; value: number
  owner: string | null; custom: Record<string, string | number | null>; archived: boolean
  created_by: string | null; created_at: string; updated_at: string
  /** system-made record number, and who or what sent them (person file; null until the migration runs) */
  record_no?: number | null; heard_via?: string
  /** the consumer behind a debt relief lead (absent until the debt relief migration runs) */
  program?: Program; dob?: string | null; address?: string; city?: string; state?: string; zip?: string
  language?: string; best_time?: string; consent_calls?: boolean; consent_sms?: boolean; consent_at?: string | null
  employment?: string; employer?: string; monthly_income?: number | null; monthly_expenses?: number | null; housing?: string
  hardship?: string; hardship_note?: string; bankruptcy?: string; prior_program?: string; campaign?: string
  qualification?: Qualification; disqualified_reason?: string
}
export type ActivityKind = 'created' | 'note' | 'call' | 'stage' | 'owner' | 'followup'
export interface Activity { id: string; record_id: string; kind: ActivityKind; body: string; by_person: string | null; at: string }
export interface FollowUp {
  id: string; record_id: string; due_at: string; kind: 'call' | 'meeting' | 'task'; note: string
  assignee: string | null; done: boolean; done_at: string | null; created_by: string | null; created_at: string
}
export type Op = 'is' | 'is_not' | 'contains' | 'gt' | 'lt' | 'before' | 'after' | 'empty' | 'not_empty'
export interface Condition { field: string; op: Op; value: string }
export interface View {
  id: string; pipeline_id: string; name: string; match: 'all' | 'any'; conditions: Condition[]; columns: string[]
  shared: boolean; sort: number; created_by: string | null; created_at: string
}

const DEBT_BLANK = {
  creditor: '', original_creditor: '', collector: '', account_type: '', account_last4: '', balance: 0, monthly_payment: null, last_payment_on: null,
  opened_on: null, status: '', lawsuit: false, validation_status: 'not_sent', validation_sent_on: null, validation_reply_on: null,
  settlement_status: 'open', settled_amount: null, settled_on: null, note: '',
}

const K = {
  pipelines: ['sales-pipelines'] as const,
  stages: ['sales-stages'] as const,
  statuses: ['sales-statuses'] as const,
  fields: ['sales-fields'] as const,
  views: ['sales-views'] as const,
  followups: ['sales-followups'] as const,
  records: (pid: string) => ['sales-records', pid] as const,
  allRecords: ['sales-records'] as const,
  activity: (rid: string) => ['sales-activity', rid] as const,
  debts: (rid: string) => ['sales-debts', rid] as const,
}
export const salesKeys = K
const fail = (error: { message: string } | null) => { if (error) throw new Error(error.message) }

function table<T>(name: string, key: QueryKey, order: string, enabled = true, ascending = true) {
  // eslint-disable-next-line react-hooks/rules-of-hooks
  useLive([name], key, enabled)
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return useQuery({
    queryKey: key, enabled,
    queryFn: async (): Promise<T[]> => {
      const { data, error } = await supabase.from(name).select('*').order(order, { ascending })
      if (error) throw error
      return data as T[]
    },
  })
}
export const usePipelines = () => table<Pipeline>('sales_pipelines', K.pipelines, 'sort')
export const useStages = () => table<Stage>('sales_stages', K.stages, 'sort')
export const useStatuses = () => table<Status>('sales_statuses', K.statuses, 'sort')
export const useFields = () => table<Field>('sales_fields', K.fields, 'sort')
export const useViews = () => table<View>('sales_views', K.views, 'sort')
export const useFollowUps = () => table<FollowUp>('sales_followups', K.followups, 'due_at')

export function useRecords(pipelineId: string | null) {
  useLive(['sales_records'], K.records(pipelineId ?? ''), !!pipelineId)
  return useQuery({
    queryKey: K.records(pipelineId ?? ''), enabled: !!pipelineId,
    queryFn: async (): Promise<SalesRecord[]> => {
      const { data, error } = await supabase.from('sales_records').select('*').eq('pipeline_id', pipelineId!).order('updated_at', { ascending: false })
      if (error) throw error
      return data as SalesRecord[]
    },
  })
}
/** every record the caller can see, for follow-ups that need a name */
export function useAllRecords() {
  useLive(['sales_records'], K.allRecords)
  return useQuery({
    queryKey: K.allRecords,
    queryFn: async (): Promise<SalesRecord[]> => {
      const { data, error } = await supabase.from('sales_records').select('*')
      if (error) throw error
      return data as SalesRecord[]
    },
  })
}
export function useActivity(recordId: string | null) {
  useLive(['sales_activity'], K.activity(recordId ?? ''), !!recordId)
  return useQuery({
    queryKey: K.activity(recordId ?? ''), enabled: !!recordId && !recordId.startsWith('tmp-'),
    queryFn: async (): Promise<Activity[]> => {
      const { data, error } = await supabase.from('sales_activity').select('*').eq('record_id', recordId!).order('at', { ascending: false })
      if (error) throw error
      return data as Activity[]
    },
  })
}

/** the debts on one lead, biggest first */
export function useDebts(recordId: string | null) {
  useLive(['sales_debts'], K.debts(recordId ?? ''), !!recordId)
  return useQuery({
    queryKey: K.debts(recordId ?? ''), enabled: !!recordId && !recordId.startsWith('tmp-'),
    queryFn: async (): Promise<Debt[]> => {
      const { data, error } = await supabase.from('sales_debts').select('*').eq('record_id', recordId!).order('balance', { ascending: false })
      if (error) throw error
      return (data as Debt[]).map(d => ({ ...d, balance: Number(d.balance), monthly_payment: d.monthly_payment == null ? null : Number(d.monthly_payment),
        settled_amount: d.settled_amount == null ? null : Number(d.settled_amount) }))
    },
  })
}

function slug(name: string) { return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'item' }

export function useSales() {
  const qc = useQueryClient()
  const me = useMe()
  const by = me.person?.id ?? null
  const now = () => new Date().toISOString()
  const log = async (record_id: string, kind: ActivityKind, body: string) => {
    const row = { id: crypto.randomUUID(), record_id, kind, body, by_person: by, at: now() }
    qc.setQueryData<Activity[]>(K.activity(record_id), l => (l ? [row, ...l] : l))
    await supabase.from('sales_activity').insert(row)
    void qc.invalidateQueries({ queryKey: K.activity(record_id) })
  }
  const stageName = (id: string) => qc.getQueryData<Stage[]>(K.stages)?.find(s => s.id === id)?.name ?? 'another stage'
  const statusName = (id: string | null) => (id ? qc.getQueryData<Status[]>(K.statuses)?.find(s => s.id === id)?.name : null)
  const personName = (id: string | null) => (id ? me.everyone.find(p => p.id === id)?.name ?? id : 'nobody')
  /* tell someone about a record of theirs that somebody else changed; a note that fails is not worth an error */
  const myName = me.person?.name ?? 'Someone'
  const recordLink = (r: Pick<SalesRecord, 'id' | 'pipeline_id'>) => `/sales/pipeline?p=${r.pipeline_id}&open=${r.id}`
  const tell = (who: string | null | undefined, kind: string, title: string, body: string, goto: string) =>
    who && who !== by ? notify(who, kind, title, body, goto).catch(() => {}) : undefined
  const aboutChange = async (r: SalesRecord, patch: Partial<SalesRecord>, mass = false) => {
    if (patch.owner !== undefined && patch.owner !== r.owner)
      await tell(patch.owner, 'owner', `${myName} gave you ${r.name}`, `${stageName(patch.stage_id ?? r.stage_id)}${mass ? ' (mass edit)' : ''}`, recordLink(r))
    else if (patch.stage_id && patch.stage_id !== r.stage_id)
      await tell(r.owner, 'stage', `${r.name} moved to ${stageName(patch.stage_id)}`, `By ${myName}, from ${stageName(r.stage_id)}`, recordLink(r))
  }

  const api = {
    /* ---- records ---- */
    async addRecord(row: Omit<SalesRecord, 'id' | 'created_at' | 'updated_at' | 'archived' | 'created_by'>): Promise<string> {
      const id = crypto.randomUUID()
      const full = { ...row, id, archived: false, created_by: by }
      await optimistic<SalesRecord[]>(qc, K.records(row.pipeline_id), l => [{ ...full, created_at: now(), updated_at: now() }, ...l],
        async () => fail((await supabase.from('sales_records').insert(full)).error), [K.allRecords])
      await log(id, 'created', `Added in ${stageName(row.stage_id)}`)
      await tell(row.owner, 'owner', `${myName} gave you ${row.name}`, `New in ${stageName(row.stage_id)}`, recordLink({ id, pipeline_id: row.pipeline_id }))
      return id
    },
    /** change a record; a new stage, status or owner is written to its activity */
    async updateRecord(r: SalesRecord, patch: Partial<Omit<SalesRecord, 'id' | 'pipeline_id' | 'created_at' | 'created_by'>>) {
      await optimistic<SalesRecord[]>(qc, K.records(r.pipeline_id), l => l.map(x => (x.id === r.id ? { ...x, ...patch, updated_at: now() } : x)),
        async () => fail((await supabase.from('sales_records').update(patch).eq('id', r.id)).error), [K.allRecords])
      if (patch.stage_id && patch.stage_id !== r.stage_id) await log(r.id, 'stage', `${stageName(r.stage_id)} → ${stageName(patch.stage_id)}${statusName(patch.status_id ?? null) ? ` · ${statusName(patch.status_id ?? null)}` : ''}`)
      else if (patch.status_id !== undefined && patch.status_id !== r.status_id) await log(r.id, 'stage', `Status: ${statusName(patch.status_id) ?? 'none'}`)
      if (patch.owner !== undefined && patch.owner !== r.owner) await log(r.id, 'owner', `Owner: ${personName(patch.owner)}`)
      await aboutChange(r, patch)
    },
    /** the same change to many records at once (the mass edit) */
    async updateMany(records: SalesRecord[], patch: Partial<Pick<SalesRecord, 'stage_id' | 'status_id' | 'owner' | 'archived'>>) {
      if (!records.length) return
      const pid = records[0].pipeline_id, ids = new Set(records.map(r => r.id))
      await optimistic<SalesRecord[]>(qc, K.records(pid), l => l.map(x => (ids.has(x.id) ? { ...x, ...patch, updated_at: now() } : x)),
        async () => fail((await supabase.from('sales_records').update(patch).in('id', [...ids])).error), [K.allRecords])
      for (const r of records) {
        if (patch.stage_id && patch.stage_id !== r.stage_id) await log(r.id, 'stage', `${stageName(r.stage_id)} → ${stageName(patch.stage_id)} (mass edit)`)
        if (patch.owner !== undefined && patch.owner !== r.owner) await log(r.id, 'owner', `Owner: ${personName(patch.owner)} (mass edit)`)
        await aboutChange(r, patch, true)
      }
    },
    async removeRecords(records: SalesRecord[]) {
      if (!records.length) return
      const pid = records[0].pipeline_id, ids = new Set(records.map(r => r.id))
      await optimistic<SalesRecord[]>(qc, K.records(pid), l => l.filter(x => !ids.has(x.id)),
        async () => fail((await supabase.from('sales_records').delete().in('id', [...ids])).error), [K.allRecords, K.followups])
    },
    async note(recordId: string, kind: 'note' | 'call', body: string) { await log(recordId, kind, body) },

    /* ---- follow-ups ---- */
    async addFollowUp(row: Pick<FollowUp, 'record_id' | 'due_at' | 'kind' | 'note' | 'assignee'>) {
      const full = { ...row, id: crypto.randomUUID(), done: false, done_at: null, created_by: by, created_at: now() }
      await optimistic<FollowUp[]>(qc, K.followups, l => [...l, full].sort((a, b) => a.due_at.localeCompare(b.due_at)),
        async () => fail((await supabase.from('sales_followups').insert(full)).error))
      const what = `${row.kind === 'meeting' ? 'Meeting' : row.kind === 'task' ? 'Task' : 'Call'} booked for ${new Date(row.due_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}${row.note ? ` - ${row.note}` : ''}`
      await log(row.record_id, 'followup', what)
      const rec = qc.getQueryData<SalesRecord[]>(K.allRecords)?.find(x => x.id === row.record_id)
      await tell(row.assignee, 'followup', `${myName} gave you a follow-up${rec ? ` on ${rec.name}` : ''}`, what, '/sales/followups')
    },
    async setFollowUpDone(f: FollowUp, done: boolean) {
      const patch = { done, done_at: done ? now() : null }
      await optimistic<FollowUp[]>(qc, K.followups, l => l.map(x => (x.id === f.id ? { ...x, ...patch } : x)),
        async () => fail((await supabase.from('sales_followups').update(patch).eq('id', f.id)).error))
    },
    async removeFollowUp(f: FollowUp) {
      await optimistic<FollowUp[]>(qc, K.followups, l => l.filter(x => x.id !== f.id),
        async () => fail((await supabase.from('sales_followups').delete().eq('id', f.id)).error))
    },

    /* ---- debts (debt relief leads) ---- */
    async addDebt(recordId: string, row: Partial<Omit<Debt, 'id' | 'record_id' | 'created_by' | 'created_at'>>) {
      const full = { ...row, id: crypto.randomUUID(), record_id: recordId, created_by: by }
      await optimistic<Debt[]>(qc, K.debts(recordId), l => [...l, { ...DEBT_BLANK, ...full, created_at: now() } as Debt],
        async () => fail((await supabase.from('sales_debts').insert(full)).error))
    },
    async updateDebt(d: Debt, patch: Partial<Omit<Debt, 'id' | 'record_id' | 'created_by' | 'created_at'>>) {
      await optimistic<Debt[]>(qc, K.debts(d.record_id), l => l.map(x => (x.id === d.id ? { ...x, ...patch } : x)),
        async () => fail((await supabase.from('sales_debts').update(patch).eq('id', d.id)).error))
    },
    async removeDebt(d: Debt) {
      await optimistic<Debt[]>(qc, K.debts(d.record_id), l => l.filter(x => x.id !== d.id),
        async () => fail((await supabase.from('sales_debts').delete().eq('id', d.id)).error))
    },

    /* ---- shaping: pipelines, stages, statuses, fields ---- */
    async addPipeline(name: string, color: string): Promise<string> {
      const list = qc.getQueryData<Pipeline[]>(K.pipelines) ?? []
      let id = slug(name), i = 2
      while (list.some(p => p.id === id)) id = `${slug(name)}-${i++}`
      const row: Pipeline = { id, name, color, sort: Math.max(0, ...list.map(p => p.sort)) + 1, active: true, visibility: 'everyone', viewers: [] }
      await optimistic<Pipeline[]>(qc, K.pipelines, l => [...l, row], async () => fail((await supabase.from('sales_pipelines').insert(row)).error))
      /* a new pipeline starts with a working shape: in, won, lost */
      for (const [n, c, s, o] of [['New', '#8B8F99', 1, null], ['Won', '#4CC38A', 2, 'won'], ['Lost', '#F07167', 3, 'lost']] as const) {
        const stageId = await api.addStage(id, n, c, o)
        void s
        await api.addStatus(stageId, n === 'New' ? 'New' : n === 'Won' ? 'Closed' : 'Not interested')
      }
      return id
    },
    async updatePipeline(id: string, patch: Partial<Omit<Pipeline, 'id'>>) {
      await optimistic<Pipeline[]>(qc, K.pipelines, l => l.map(p => (p.id === id ? { ...p, ...patch } : p)),
        async () => fail((await supabase.from('sales_pipelines').update(patch).eq('id', id)).error))
    },
    async addStage(pipelineId: string, name: string, color: string, outcome: Stage['outcome'] = null): Promise<string> {
      const list = (qc.getQueryData<Stage[]>(K.stages) ?? []).filter(s => s.pipeline_id === pipelineId)
      const row: Stage = { id: crypto.randomUUID(), pipeline_id: pipelineId, name, color, sort: Math.max(0, ...list.map(s => s.sort)) + 1, active: true, outcome }
      await optimistic<Stage[]>(qc, K.stages, l => [...l, row], async () => fail((await supabase.from('sales_stages').insert(row)).error))
      return row.id
    },
    async updateStage(id: string, patch: Partial<Omit<Stage, 'id' | 'pipeline_id'>>) {
      await optimistic<Stage[]>(qc, K.stages, l => l.map(s => (s.id === id ? { ...s, ...patch } : s)),
        async () => fail((await supabase.from('sales_stages').update(patch).eq('id', id)).error))
    },
    async addStatus(stageId: string, name: string) {
      const list = (qc.getQueryData<Status[]>(K.statuses) ?? []).filter(s => s.stage_id === stageId)
      const row: Status = { id: crypto.randomUUID(), stage_id: stageId, name, sort: Math.max(0, ...list.map(s => s.sort)) + 1, active: true }
      await optimistic<Status[]>(qc, K.statuses, l => [...l, row], async () => fail((await supabase.from('sales_statuses').insert(row)).error))
    },
    async updateStatus(id: string, patch: Partial<Omit<Status, 'id' | 'stage_id'>>) {
      await optimistic<Status[]>(qc, K.statuses, l => l.map(s => (s.id === id ? { ...s, ...patch } : s)),
        async () => fail((await supabase.from('sales_statuses').update(patch).eq('id', id)).error))
    },
    /** swap two neighbours' places in any ordered list (stages, statuses, fields, views) */
    async swap(tableName: 'sales_stages' | 'sales_statuses' | 'sales_fields' | 'sales_views', a: { id: string; sort: number }, b: { id: string; sort: number }) {
      const key = { sales_stages: K.stages, sales_statuses: K.statuses, sales_fields: K.fields, sales_views: K.views }[tableName]
      await optimistic<{ id: string; sort: number }[]>(qc, key,
        l => l.map(x => (x.id === a.id ? { ...x, sort: b.sort } : x.id === b.id ? { ...x, sort: a.sort } : x)).sort((x, y) => x.sort - y.sort),
        async () => {
          fail((await supabase.from(tableName).update({ sort: b.sort }).eq('id', a.id)).error)
          fail((await supabase.from(tableName).update({ sort: a.sort }).eq('id', b.id)).error)
        })
    },
    async addField(row: Pick<Field, 'pipeline_id' | 'label' | 'type' | 'options'>) {
      const list = qc.getQueryData<Field[]>(K.fields) ?? []
      let id = slug(row.label).replace(/-/g, '_'), i = 2
      while (list.some(f => f.id === id) || ['name', 'company', 'phone', 'email', 'source', 'value', 'owner', 'stage', 'status', 'created', 'updated', 'followup'].includes(id)) id = `${slug(row.label).replace(/-/g, '_')}_${i++}`
      const full: Field = { ...row, id, sort: Math.max(0, ...list.map(f => f.sort)) + 1, active: true }
      await optimistic<Field[]>(qc, K.fields, l => [...l, full], async () => fail((await supabase.from('sales_fields').insert(full)).error))
    },
    async updateField(id: string, patch: Partial<Omit<Field, 'id'>>) {
      await optimistic<Field[]>(qc, K.fields, l => l.map(f => (f.id === id ? { ...f, ...patch } : f)),
        async () => fail((await supabase.from('sales_fields').update(patch).eq('id', id)).error))
    },

    /* ---- saved views ---- */
    async saveView(v: Omit<View, 'id' | 'created_by' | 'created_at' | 'sort'> & { id?: string }): Promise<string> {
      if (v.id) {
        const { id, ...patch } = v
        await optimistic<View[]>(qc, K.views, l => l.map(x => (x.id === id ? { ...x, ...patch } : x)),
          async () => fail((await supabase.from('sales_views').update(patch).eq('id', id)).error))
        return id
      }
      const list = qc.getQueryData<View[]>(K.views) ?? []
      const row: View = { ...v, id: crypto.randomUUID(), created_by: by, created_at: now(), sort: Math.max(0, ...list.map(x => x.sort)) + 1 }
      await optimistic<View[]>(qc, K.views, l => [...l, row], async () => fail((await supabase.from('sales_views').insert(row)).error))
      return row.id
    },
    async removeView(id: string) {
      await optimistic<View[]>(qc, K.views, l => l.filter(x => x.id !== id),
        async () => fail((await supabase.from('sales_views').delete().eq('id', id)).error))
    },
  }
  return api
}

export { tempId }
