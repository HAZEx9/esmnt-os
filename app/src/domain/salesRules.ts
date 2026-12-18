// Quasar · designed and built by Haze
import type { Condition, Field, FollowUp, Op, SalesRecord, Stage, Status, View } from '../data/pipeline'

/* Saved views ("rules"): conditions on a record's fields, matched ALL or ANY, and the columns
   shown. One registry of fields - the built-in ones and each custom field - so the builder's
   lists, its operators and the matching all come from the same place. */

export type Kind = 'text' | 'number' | 'date' | 'select' | 'person' | 'stage' | 'status'
export interface FieldDef { key: string; label: string; kind: Kind; options?: { value: string; label: string }[] }

export const OPS: Record<Kind, { op: Op; label: string }[]> = {
  text:   [{ op: 'contains', label: 'contains' }, { op: 'is', label: 'is' }, { op: 'is_not', label: 'is not' }, { op: 'empty', label: 'is empty' }, { op: 'not_empty', label: 'is not empty' }],
  number: [{ op: 'gt', label: 'more than' }, { op: 'lt', label: 'less than' }, { op: 'is', label: 'equals' }, { op: 'empty', label: 'is empty' }],
  date:   [{ op: 'before', label: 'before' }, { op: 'after', label: 'after' }, { op: 'is', label: 'on' }, { op: 'empty', label: 'is empty' }, { op: 'not_empty', label: 'is set' }],
  select: [{ op: 'is', label: 'is' }, { op: 'is_not', label: 'is not' }, { op: 'empty', label: 'is empty' }, { op: 'not_empty', label: 'is set' }],
  person: [{ op: 'is', label: 'is' }, { op: 'is_not', label: 'is not' }, { op: 'empty', label: 'is nobody' }],
  stage:  [{ op: 'is', label: 'is' }, { op: 'is_not', label: 'is not' }],
  status: [{ op: 'is', label: 'is' }, { op: 'is_not', label: 'is not' }, { op: 'empty', label: 'is empty' }],
}
export const needsValue = (op: Op) => op !== 'empty' && op !== 'not_empty'

/** the value "me": a condition on the owner that always means whoever is looking */
export const ME = '@me'

export function fieldDefs(pipelineId: string, stages: Stage[], statuses: Status[], fields: Field[], people: { id: string; name: string }[]): FieldDef[] {
  const st = stages.filter(s => s.pipeline_id === pipelineId && s.active)
  const stIds = new Set(st.map(s => s.id))
  return [
    { key: 'name', label: 'Name', kind: 'text' },
    { key: 'company', label: 'What they do', kind: 'text' },
    { key: 'phone', label: 'Phone', kind: 'text' },
    { key: 'email', label: 'Email', kind: 'text' },
    { key: 'source', label: 'Source', kind: 'text' },
    { key: 'value', label: 'Value', kind: 'number' },
    { key: 'owner', label: 'Owner', kind: 'person', options: [{ value: ME, label: 'Me (whoever is looking)' }, ...people.map(p => ({ value: p.id, label: p.name }))] },
    { key: 'stage', label: 'Stage', kind: 'stage', options: st.map(s => ({ value: s.id, label: s.name })) },
    { key: 'status', label: 'Status', kind: 'status', options: statuses.filter(s => stIds.has(s.stage_id) && s.active).map(s => ({ value: s.id, label: `${st.find(x => x.id === s.stage_id)?.name} · ${s.name}` })) },
    { key: 'followup', label: 'Next follow-up', kind: 'date' },
    { key: 'created', label: 'Added', kind: 'date' },
    ...fields.filter(f => f.active && (!f.pipeline_id || f.pipeline_id === pipelineId)).map(f => ({
      key: `custom.${f.id}`, label: f.label, kind: f.type as Kind, options: f.type === 'select' ? f.options.map(o => ({ value: o, label: o })) : undefined,
    })),
  ]
}

/** a record's value for a field, as text for comparison (dates as YYYY-MM-DD) */
export function valueOf(r: SalesRecord, key: string, next: Map<string, FollowUp>): string {
  switch (key) {
    case 'stage': return r.stage_id
    case 'status': return r.status_id ?? ''
    case 'owner': return r.owner ?? ''
    case 'value': return String(r.value ?? '')
    case 'created': return r.created_at.slice(0, 10)
    case 'followup': return next.get(r.id)?.due_at.slice(0, 10) ?? ''
    default:
      if (key.startsWith('custom.')) { const v = r.custom?.[key.slice(7)]; return v === null || v === undefined ? '' : String(v) }
      return String((r as unknown as Record<string, unknown>)[key] ?? '')
  }
}

function test(actual: string, c: Condition, kind: Kind, me: string | null): boolean {
  const want = c.value === ME ? me ?? '' : c.value
  const a = actual.toLowerCase(), w = want.toLowerCase()
  switch (c.op) {
    case 'empty': return actual === '' || (kind === 'number' && Number(actual) === 0)
    case 'not_empty': return actual !== ''
    case 'is': return kind === 'number' ? Number(actual) === Number(want) : a === w
    case 'is_not': return a !== w
    case 'contains': return a.includes(w)
    case 'gt': return actual !== '' && Number(actual) > Number(want)
    case 'lt': return actual !== '' && Number(actual) < Number(want)
    case 'before': return actual !== '' && actual < want
    case 'after': return actual !== '' && actual > want
  }
}

/** does this record match the view? (an empty view matches everything) */
export function matches(r: SalesRecord, v: Pick<View, 'match' | 'conditions'>, defs: FieldDef[], next: Map<string, FollowUp>, me: string | null) {
  const usable = v.conditions.filter(c => defs.some(d => d.key === c.field) && (!needsValue(c.op) || c.value !== ''))
  if (!usable.length) return true
  const ok = (c: Condition) => test(valueOf(r, c.field, next), c, defs.find(d => d.key === c.field)!.kind, me)
  return v.match === 'any' ? usable.some(ok) : usable.every(ok)
}

/** the earliest open follow-up of each record */
export function nextFollowUps(followups: FollowUp[]) {
  const m = new Map<string, FollowUp>()
  for (const f of followups) if (!f.done && (!m.has(f.record_id) || f.due_at < m.get(f.record_id)!.due_at)) m.set(f.record_id, f)
  return m
}

export const DEFAULT_COLUMNS = ['stage', 'owner', 'value', 'followup', 'source', 'created']
