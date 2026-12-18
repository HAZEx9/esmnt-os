// Quasar · designed and built by Haze
/* Demo mode (`npm run dev:demo`): a stand-in for the Supabase client that keeps every table
   in the browser, so the app runs with no database and no sign-in. It speaks only the part of
   supabase-js the app uses: from() with select / insert / update / upsert / delete and
   eq / in / gte / lte / match / order / limit / range / single / maybeSingle; rpc('spin'), rpc('leave_group');
   functions.invoke('staff-admin'); realtime channels; and auth.

   Rows live in localStorage, so edits survive a reload. Open any page with ?demo-reset to
   throw them away and start again from the dummy data in demoData.ts. Never in a build:
   lib/supabase.ts only loads this when VITE_DEMO is set. */
import type { SupabaseClient } from '@supabase/supabase-js'
import { todayYmd } from '../domain/dates'
import { DEMO_PERSON, seedTables, type Tables } from './demoData'
import { pipelineRows } from './productsDemo'
import { watchWrite } from '../lib/feedback'
import { friendly } from '../components/Toast'

type Row = Record<string, unknown>
interface PgError { message: string; code: string; details: string; hint: string }
interface Result { data: unknown; error: PgError | null; count: null; status: number; statusText: string }

const STORE = 'esmnt-os-demo-db:v2'
const now = () => new Date().toISOString()
const uuid = () => crypto.randomUUID()

/* Keys and column defaults, as in supabase/migrations. */
const SCHEMA: Record<string, { pk: string[]; unique?: string[][]; defaults?: () => Row }> = {
  shifts: { pk: ['id'], defaults: () => ({ sort: 0 }) },
  people: {
    pk: ['id'], defaults: () => ({
      alias: null, title: null, manager_id: null, shift_id: null, badge: null, email: null, phone: null,
      dob: null, start_date: null, note: null, payroll: null, owner: false, status: 'active', end_date: null, left_reason: '',
      created_at: now(), updated_at: now(),
    }),
  },
  settings: { pk: ['id'], defaults: () => ({ id: true, grace_min: 15, late_penalty: 1, fx_jod_per_usd: 0.709, hidden_groups: [] }) },
  profiles: {
    pk: ['user_id'], defaults: () => ({
      created_at: now(), role_id: null, status: 'active', suspended_reason: '', suspended_at: null, device: 'any',
      extra_pages: [], removed_pages: [], extra_powers: [], removed_powers: [],
    }),
  },
  roles: { pk: ['id'], defaults: () => ({ description: '', pages: [], powers: [], sort: 0 }) },
  desks: { pk: ['id'], defaults: () => ({ profile: 'agent', agent_id: null, note: '' }) },
  desk_items: { pk: ['desk_id', 'item'], defaults: () => ({ status: 'new', serial: '' }) },
  clock_days: { pk: ['person_id', 'day'], defaults: () => ({ clock_in: null, clock_out: null, manual_break: 75, updated_at: now(), updated_by: null }) },
  breaks: { pk: ['person_id', 'day', 'kind'], defaults: () => ({ used_min: 0, running_since: null }) },
  away: { pk: ['person_id', 'day', 'kind'], defaults: () => ({ used_min: 0, running_since: null, set_by: null }) },
  leave_requests: {
    pk: ['id'], defaults: () => ({ id: uuid(), note: '', status: 'pending', created_by: null, decided_by: null, created_at: now(), decided_at: null }),
  },
  saturdays: { pk: ['person_id', 'day'] },
  deals: {
    pk: ['id'], unique: [['deal_ref']],
    defaults: () => ({ id: uuid(), title: '', fished_from: null, note: '', tags: [], gif: '', created_at: now() }),
  },
  spins: { pk: ['id'], defaults: () => ({ id: uuid(), created_at: now() }) },
  base_pay: { pk: ['person_id'], defaults: () => ({ monthly_jod: 0 }) },
  commission_filings: {
    pk: ['id'], unique: [['person_id', 'period']],
    defaults: () => ({ id: uuid(), filed_by: null, decided_by: null, created_at: now(), decided_at: null }),
  },
  warnings: { pk: ['id'], defaults: () => ({ id: uuid(), day: todayYmd(), level: '', category: '', violation_day: null, hearing_day: null, clause: '', issued_by: null, created_at: now() }) },
  suspensions: { pk: ['id'], defaults: () => ({ id: uuid(), imposed_by: null, created_at: now() }) },
  hr_files: {
    pk: ['person_id'], unique: [['employee_no']],
    defaults: () => ({
      employee_no: null, name_ar: '', title_ar: '', department: '', id_number: '', nationality: '', address: '',
      contract_start: null, contract_end: null, probation_end: null, rest_day: '', id_doc_path: null, updated_at: now(),
    }),
  },
  hr_documents: {
    pk: ['id'], defaults: () => ({
      id: uuid(), doc_no: '', title: '', fields: {}, warning_id: null, delivery: '', scan_path: null, issued_on: todayYmd(), issued_by: null, created_at: now(),
    }),
  },
  courses: {
    pk: ['id'], defaults: () => ({
      id: `c-${uuid()}`, detail: '', body: '', minutes: 60, kind: 'core', mandatory: false, quiz: null, created_by: null, created_at: now(),
    }),
  },
  course_assignments: {
    pk: ['id'], defaults: () => ({ id: uuid(), due: null, status: 'assigned', assigned_by: null, created_at: now(), done_at: null }),
  },
  course_progress: { pk: ['person_id', 'course_id'], defaults: () => ({ cleared: {}, accuracy: {}, boss: false, boss_accuracy: null }) },
  announcements: {
    pk: ['id'], defaults: () => ({
      id: uuid(), body: '', tag: 'info', pinned: false, holiday_from: null, holiday_to: null, posted_by: null, created_at: now(),
    }),
  },
  tickets: {
    pk: ['id'], defaults: () => ({ id: uuid(), desk_id: null, body: '', priority: 'normal', status: 'open', created_at: now(), updated_at: now() }),
  },
  notifications: { pk: ['id'], defaults: () => ({ id: uuid(), body: '', goto: '', read: false, created_at: now() }) },
  fin_lines: { pk: ['id'], defaults: () => ({ id: uuid(), vendor: '', note: '', created_by: null, created_at: now() }) },
  dividends: { pk: ['period'] },
  bank_withdrawals: { pk: ['id'], defaults: () => ({ id: uuid(), day: todayYmd(), note: '', created_by: null, created_at: now() }) },
  applications: {
    pk: ['id'], defaults: () => ({
      id: uuid(), email: null, phone: null, position: 'Sales agent', source: '', stage: 'new', status: '', rating: null, notes: '', person_id: null,
      created_by: null, created_at: now(), updated_at: now(),
      name_ar: '', national_id: null, gender: '', nationality: '', citizenship: '', religion: '', marital_status: '', dob: null, country: '', address: '',
      linkedin: '', referred_by: null, first_time: null, worked_before: null, worked_period: '', has_license: null, graduate: null, university: '', major: '',
      shift_id: null, start_date: null, photo_path: null, resume_path: null, resume_name: null,
      recording_path: null, recording_name: null, recording_type: null, recording_size: null, extra: {},
    }),
  },
  interview_questions: { pk: ['id'], defaults: () => ({ id: uuid(), position: null, sort: 0, active: true, created_by: null, created_at: now() }) },
  interviews: {
    pk: ['id'], defaults: () => ({
      id: uuid(), held_on: todayYmd(), interviewer: null, recording_path: null, recording_name: null, recording_type: null,
      recording_size: null, summary: '', verdict: null, created_at: now(),
      kind: 'first', starts_at: null, ends_at: null, mode: 'individual', outcome: '', ratings: {}, form: {},
    }),
  },
  application_events: {
    pk: ['id'], defaults: () => ({ id: uuid(), from_stage: null, to_stage: null, status: '', text: '', created_by: null, created_at: now() }),
  },
  interview_answers: { pk: ['interview_id', 'question_id'], defaults: () => ({ score: null, note: '' }) },
  changelogs: { pk: ['id'], defaults: () => ({ url: '', sort: 0 }) },
  sales_tree_nodes: { pk: ['id'], defaults: () => ({ id: uuid(), parent_id: null, kind: 'step', label: '', title: '', say: '', tip: '', goto_id: null, sort: 0, updated_by: null, updated_at: now() }) },
  sales_playbook: { pk: ['id'], defaults: () => ({ id: uuid(), body: '', tags: '', sort: 0, updated_by: null, updated_at: now() }) },
  sales_pipelines: { pk: ['id'], defaults: () => ({ color: '#2F6BFF', sort: 0, active: true, visibility: 'everyone', viewers: [], product_id: null }) },
  sales_stages: { pk: ['id'], defaults: () => ({ id: uuid(), color: '#8B8F99', sort: 0, active: true, outcome: null }) },
  sales_statuses: { pk: ['id'], defaults: () => ({ id: uuid(), sort: 0, active: true }) },
  sales_fields: { pk: ['id'], defaults: () => ({ pipeline_id: null, options: [], sort: 0, active: true }) },
  sales_records: {
    pk: ['id'], defaults: () => ({
      id: uuid(), status_id: null, company: '', phone: '', email: '', source: '', value: 0, owner: null, custom: {}, archived: false,
      created_by: null, created_at: now(), updated_at: now(),
    }),
  },
  sales_activity: { pk: ['id'], defaults: () => ({ id: uuid(), body: '', by_person: null, at: now() }) },
  sales_followups: { pk: ['id'], defaults: () => ({ id: uuid(), kind: 'call', note: '', assignee: null, done: false, done_at: null, created_by: null, created_at: now() }) },
  sales_views: { pk: ['id'], defaults: () => ({ id: uuid(), match: 'all', conditions: [], columns: [], shared: true, sort: 0, created_by: null, created_at: now() }) },
  avatars: { pk: ['person_id'], defaults: () => ({ config: {}, updated_at: now() }) },
  home_pins: { pk: ['person_id'], defaults: () => ({ paths: [], updated_at: now() }) },
  chat_groups: { pk: ['id'], defaults: () => ({ id: uuid(), created_by: null, created_at: now() }) },
  chat_messages: { pk: ['id'], defaults: () => ({ id: uuid(), author: null, created_at: now(), edited_at: null, deleted: false }) },
  chat_reads: { pk: ['person_id', 'channel'], defaults: () => ({ read_at: now() }) },
  requests: {
    pk: ['id'], defaults: () => ({ id: uuid(), body: '', priority: 'normal', status: 'open', assignee: null, created_at: now(), updated_at: now() }),
  },
  request_replies: { pk: ['id'], defaults: () => ({ id: uuid(), author: null, created_at: now() }) },
  changelog_entries: {
    pk: ['id'], defaults: () => ({ id: uuid(), day: todayYmd(), version: '', kind: 'improved', body: '', author: null, created_at: now() }),
  },
  /* Products (ESMNT OS), as in 20261217120000_products.sql */
  products: { pk: ['id'], defaults: () => ({ tagline: '', category: '', status: 'building', url: '', admin_url: '', colour: '#9D7BFF', version: '', stack: 'other', connector: 'none', owner_id: null, launched_on: null, domain_expires: null, ssl_expires: null, notes: '', sort: 0, created_at: now(), updated_at: now() }) },
  customers: { pk: ['id'], defaults: () => ({ id: uuid(), domain: '', country: '', contact_name: '', contact_email: '', owner_id: null, health: 'good', notes: '', created_at: now() }) },
  plans: { pk: ['id'], defaults: () => ({ price_usd: 0, billing: 'month', seats: null, features: [], active: true, sort: 0 }) },
  subscriptions: { pk: ['id'], defaults: () => ({ id: uuid(), plan_id: null, status: 'active', seats: 1, mrr_usd: 0, started_on: todayYmd(), renews_on: null, trial_ends: null, cancelled_on: null, external_ref: '', created_at: now() }) },
  product_users: { pk: ['id'], unique: [['product_id', 'email']], defaults: () => ({ id: uuid(), customer_id: null, external_id: '', name: '', email: '', role: 'member', status: 'active', last_seen_at: null, created_at: now() }) },
  feature_flags: { pk: ['id'], unique: [['product_id', 'key']], defaults: () => ({ id: uuid(), description: '', rollout: 'off', plan_ids: [], customer_ids: [], updated_by: null, updated_at: now() }) },
  support_tickets: { pk: ['id'], unique: [['ref']], defaults: () => ({ id: uuid(), ref: nextRef(), customer_id: null, requester_email: '', body: '', priority: 'normal', status: 'open', assignee: null, created_at: now(), updated_at: now() }) },
  support_replies: { pk: ['id'], defaults: () => ({ id: uuid(), author_id: null, internal: false, created_at: now() }) },
  releases: { pk: ['id'], defaults: () => ({ id: uuid(), kind: 'release', version: '', notes: '', status: 'done', severity: null, happened_on: todayYmd(), created_by: null, created_at: now() }) },
  product_team: { pk: ['product_id', 'person_id'], defaults: () => ({ role: 'member', added_by: null, added_at: now() }) },
  product_audit: { pk: ['id'], defaults: () => ({ at: now(), actor_id: null, product_id: null, target: '', detail: {} }) },
}

/* the support_ref_seq sequence */
const nextRef = () => 1 + Math.max(1000, ...((db?.support_tickets ?? []) as Row[]).map(t => Number(t.ref) || 0))

/* what the audit trigger on the product tables writes, here done by hand after each write */
const AUDITED = new Set(['products', 'plans', 'subscriptions', 'product_users', 'feature_flags', 'support_tickets', 'releases'])
function audit(table: string, op: string, list: Row[], actor: string | null) {
  if (!AUDITED.has(table)) return
  const log = rows('product_audit')
  for (const r of list) {
    const id = 1 + Math.max(0, ...log.map(a => Number(a.id) || 0))
    log.push({
      id, at: now(), actor_id: actor, product_id: table === 'products' ? r.id : r.product_id ?? null, action: `${table}.${op}`,
      target: String(r.name ?? r.key ?? r.subject ?? r.title ?? r.email ?? r.id ?? ''), detail: copy(r),
    })
  }
}

/* Postgres hands `time` columns back as HH:MM:SS; the app writes HH:MM. */
const TIME_COLS = new Set(['start_time', 'end_time', 'clock_in', 'clock_out', 'running_since'])
const normalize = (row: Row) => {
  for (const k of Object.keys(row)) {
    const v = row[k]
    if (TIME_COLS.has(k) && typeof v === 'string' && /^\d\d:\d\d$/.test(v)) row[k] = `${v}:00`
  }
  return row
}

/* What `on delete cascade` / `set null` would do when a person, desk, course or day goes. */
const CASCADE: Record<string, { table: string; col: string; key: string; null?: boolean }[]> = {
  people: [
    ...['clock_days', 'leave_requests', 'saturdays', 'deals', 'spins', 'base_pay', 'commission_filings', 'warnings', 'suspensions',
      'course_assignments', 'course_progress', 'profiles', 'hr_files', 'hr_documents'].map(table => ({ table, col: 'person_id', key: 'id' })),
    { table: 'tickets', col: 'created_by', key: 'id' },
    { table: 'notifications', col: 'recipient', key: 'id' },
    { table: 'chat_reads', col: 'person_id', key: 'id' },
    { table: 'home_pins', col: 'person_id', key: 'id' },
    { table: 'avatars', col: 'person_id', key: 'id' },
    { table: 'requests', col: 'created_by', key: 'id' },
    { table: 'chat_messages', col: 'author', key: 'id', null: true },
    { table: 'people', col: 'manager_id', key: 'id', null: true },
    { table: 'desks', col: 'agent_id', key: 'id', null: true },
  ],
  clock_days: [{ table: 'breaks', col: 'person_id', key: 'person_id' }, { table: 'away', col: 'person_id', key: 'person_id' }],
  desks: [{ table: 'desk_items', col: 'desk_id', key: 'id' }, { table: 'tickets', col: 'desk_id', key: 'id', null: true }],
  courses: [{ table: 'course_assignments', col: 'course_id', key: 'id' }, { table: 'course_progress', col: 'course_id', key: 'id' }],
  applications: [{ table: 'interviews', col: 'application_id', key: 'id' }, { table: 'application_events', col: 'application_id', key: 'id' }],
  requests: [{ table: 'request_replies', col: 'request_id', key: 'id' }],
  interviews: [{ table: 'interview_answers', col: 'interview_id', key: 'id' }],
  interview_questions: [{ table: 'interview_answers', col: 'question_id', key: 'id' }],
  changelogs: [{ table: 'changelog_entries', col: 'log_id', key: 'id' }],
  sales_pipelines: [{ table: 'sales_stages', col: 'pipeline_id', key: 'id' }, { table: 'sales_fields', col: 'pipeline_id', key: 'id' }, { table: 'sales_views', col: 'pipeline_id', key: 'id' }],
  sales_stages: [{ table: 'sales_statuses', col: 'stage_id', key: 'id' }],
  sales_tree_nodes: [{ table: 'sales_tree_nodes', col: 'parent_id', key: 'id' }, { table: 'sales_tree_nodes', col: 'goto_id', key: 'id', null: true }],
  sales_records: [{ table: 'sales_activity', col: 'record_id', key: 'id' }, { table: 'sales_followups', col: 'record_id', key: 'id' }],
}

const pgError = (message: string, code = 'P0001'): PgError => ({ message, code, details: '', hint: '' })
const ok = (data: unknown, status = 200): Result => ({ data, error: null, count: null, status, statusText: 'OK' })
const fail = (error: PgError, status = 400): Result => ({ data: null, error, count: null, status, statusText: 'Bad Request' })
const copy = <T,>(v: T): T => structuredClone(v)

/* ------------------------------------------------------------------ the tables */
function load(): Tables {
  try {
    if (new URLSearchParams(location.search).has('demo-reset')) {
      localStorage.removeItem(STORE)
      const url = new URL(location.href); url.searchParams.delete('demo-reset'); history.replaceState(null, '', url)
    }
    const saved = localStorage.getItem(STORE)
    if (saved) {
      // a demo saved before a feature existed gets that feature's starting rows, not empty tables
      const tables = JSON.parse(saved) as Tables, seed = seedTables()
      for (const t of Object.keys(seed)) if (!(t in tables)) tables[t] = seed[t]
      return tables
    }
  } catch { /* storage blocked or corrupt: start from the dummy data */ }
  return seedTables()
}
let db: Tables = load()
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(db)) } catch { /* keep going in memory */ } }
const rows = (t: string) => (db[t] ??= [])

/* A real database takes a moment, so the demo does too: that is what lets loading states and
   instant (optimistic) updates show as they will in production. ?demo-latency=0 turns it off
   (remembered on this device; ?demo-latency=1 brings it back). From the console,
   quasarDemo.failNext() makes the next save fail, to watch a change roll back. */
const LAG_KEY = 'quasar-demo-latency'
try {
  const q = new URLSearchParams(location.search).get('demo-latency')
  if (q !== null) localStorage.setItem(LAG_KEY, q === '0' ? '0' : '1')
} catch { /* storage blocked: keep the default */ }
const lagOn = (() => { try { return localStorage.getItem(LAG_KEY) !== '0' } catch { return true } })()
const lag = (kind: 'read' | 'write') => {
  if (!lagOn) return Promise.resolve()
  const [lo, hi] = kind === 'read' ? [120, 280] : [300, 700]
  return new Promise<void>(r => setTimeout(r, lo + Math.random() * (hi - lo)))
}
let failNext = false
Object.assign(window, { quasarDemo: { failNext: () => { failNext = true; return 'The next save will fail.' } } })

/* ------------------------------------------------------------------ realtime */
type Listener = { table: string; fn: () => void }
const listeners = new Set<Listener>()
const changed = (tables: Iterable<string>) => {
  const set = new Set(tables)
  queueMicrotask(() => listeners.forEach(l => { if (set.has(l.table)) l.fn() }))
}
// another tab of the demo saved: pick its rows up and refresh everything on screen
addEventListener('storage', e => {
  if (e.key !== STORE || !e.newValue) return
  db = JSON.parse(e.newValue) as Tables
  changed(Object.keys(SCHEMA))
})

class Channel {
  private mine: Listener[] = []
  on(_type: string, filter: { table?: string }, fn: () => void) {
    if (filter.table) this.mine.push({ table: filter.table, fn })
    return this
  }
  subscribe() { this.mine.forEach(l => listeners.add(l)); return this }
  unsubscribe() { this.mine.forEach(l => listeners.delete(l)); return Promise.resolve('ok') }
}

/* ------------------------------------------------------------------ queries */
type Op = 'select' | 'insert' | 'update' | 'upsert' | 'delete'
const cmp = (a: unknown, b: unknown) => (a == null ? -1 : b == null ? 1 : a < b ? -1 : a > b ? 1 : 0)
/* as in Postgres, a null never clashes with another null */
const sameKey = (cols: string[], a: Row, b: Row) => cols.every(c => a[c] != null && a[c] === b[c])

class Query implements PromiseLike<Result> {
  private readonly table: string
  private op: Op = 'select'
  private cols = '*'
  private returning = false
  private payload: Row[] = []
  private patch: Row = {}
  private conflict: string[] | null = null
  private filters: ((r: Row) => boolean)[] = []
  private sorts: { col: string; asc: boolean }[] = []
  private window: [number, number] | null = null
  private one: 'single' | 'maybe' | null = null

  constructor(table: string) { this.table = table }

  select(cols = '*') { if (this.op === 'select') this.cols = cols; else this.returning = true; return this }
  insert(v: Row | Row[]) { this.op = 'insert'; this.payload = [v].flat(); return this }
  upsert(v: Row | Row[], o?: { onConflict?: string }) {
    this.op = 'upsert'; this.payload = [v].flat()
    this.conflict = o?.onConflict ? o.onConflict.split(',').map(s => s.trim()) : null
    return this
  }
  update(patch: Row) { this.op = 'update'; this.patch = patch; return this }
  delete() { this.op = 'delete'; return this }

  eq(c: string, v: unknown) { this.filters.push(r => r[c] === v); return this }
  neq(c: string, v: unknown) { this.filters.push(r => r[c] !== v); return this }
  in(c: string, vs: unknown[]) { this.filters.push(r => vs.includes(r[c])); return this }
  gte(c: string, v: unknown) { this.filters.push(r => cmp(r[c], v) >= 0); return this }
  lte(c: string, v: unknown) { this.filters.push(r => cmp(r[c], v) <= 0); return this }
  gt(c: string, v: unknown) { this.filters.push(r => cmp(r[c], v) > 0); return this }
  lt(c: string, v: unknown) { this.filters.push(r => cmp(r[c], v) < 0); return this }
  match(o: Row) { Object.entries(o).forEach(([c, v]) => this.eq(c, v)); return this }
  order(col: string, o?: { ascending?: boolean }) { this.sorts.push({ col, asc: o?.ascending ?? true }); return this }
  limit(n: number) { this.window = [0, n - 1]; return this }
  range(from: number, to: number) { this.window = [from, to]; return this }
  single() { this.one = 'single'; return this }
  maybeSingle() { this.one = 'maybe'; return this }

  then<A = Result, B = never>(done?: ((r: Result) => A | PromiseLike<A>) | null, failed?: ((e: unknown) => B | PromiseLike<B>) | null) {
    if (this.op === 'select') return lag('read').then(() => this.run()).then(done, failed)
    const method = this.op === 'delete' ? 'DELETE' : this.op === 'update' ? 'PATCH' : 'POST'
    return watchWrite(this.table, method, false, () => lag('write').then(() => this.run()),
      async r => (r.error ? friendly(r.error.message) : null)).then(done, failed)
  }

  private schema() { return SCHEMA[this.table] ?? { pk: ['id'] } }
  private matches() { return rows(this.table).filter(r => this.filters.every(f => f(r))) }

  private shape(list: Row[]): Result {
    let out = list
    for (const s of [...this.sorts].reverse()) out = [...out].sort((a, b) => (s.asc ? 1 : -1) * cmp(a[s.col], b[s.col]))
    if (this.window) out = out.slice(this.window[0], this.window[1] + 1)
    if (this.cols.trim() !== '*') {
      const keep = this.cols.split(',').map(c => c.trim())
      out = out.map(r => Object.fromEntries(keep.map(c => [c, r[c]])))
    }
    out = copy(out)
    if (this.one) {
      if (out.length === 1) return ok(out[0])
      if (this.one === 'maybe' && out.length === 0) return ok(null)
      return fail(pgError('JSON object requested, multiple (or no) rows returned', 'PGRST116'), 406)
    }
    return ok(out)
  }

  /* A row that would break the primary key or a unique constraint. */
  private clash(row: Row, ignore?: Row) {
    const s = this.schema()
    return [s.pk, ...(s.unique ?? [])].some(cols => rows(this.table).some(r => r !== ignore && sameKey(cols, r, row)))
  }

  private cascade(table: string, gone: Row[], touched: Set<string>) {
    for (const rule of CASCADE[table] ?? []) {
      const keys = new Set(gone.map(g => g[rule.key]))
      const hit = (r: Row) => keys.has(r[rule.col]) && (table !== 'clock_days' || gone.some(g => g.person_id === r.person_id && g.day === r.day))
      if (rule.null) rows(rule.table).forEach(r => { if (hit(r)) r[rule.col] = null })
      else {
        const dropped = rows(rule.table).filter(hit)
        db[rule.table] = rows(rule.table).filter(r => !hit(r))
        if (dropped.length) this.cascade(rule.table, dropped, touched)
      }
      touched.add(rule.table)
    }
  }

  private run(): Result {
    if (this.op === 'select') return this.shape(this.matches())
    if (failNext) { failNext = false; return fail(pgError('Demo: this save was made to fail on purpose.'), 500) }

    const touched = new Set([this.table])
    const s = this.schema()
    let written: Row[] = []

    if (this.op === 'insert') {
      const fresh = this.payload.map(p => normalize({ ...s.defaults?.(), ...copy(p) }))
      for (const [i, r] of fresh.entries()) {
        if (this.clash(r) || fresh.slice(0, i).some(o => [s.pk, ...(s.unique ?? [])].some(c => sameKey(c, o, r))))
          return fail(pgError(`duplicate key value violates unique constraint on "${this.table}"`, '23505'), 409)
      }
      rows(this.table).push(...fresh)
      written = fresh
    } else if (this.op === 'upsert') {
      const key = this.conflict ?? s.pk
      for (const p of this.payload) {
        const found = rows(this.table).find(r => sameKey(key, r, p))
        if (found) { Object.assign(found, normalize(copy(p))); written.push(found) }
        else {
          const r = normalize({ ...s.defaults?.(), ...copy(p) })
          if (this.clash(r)) return fail(pgError(`duplicate key value violates unique constraint on "${this.table}"`, '23505'), 409)
          rows(this.table).push(r); written.push(r)
        }
      }
    } else if (this.op === 'update') {
      written = this.matches()
      const patch = normalize(copy(this.patch))
      for (const r of written) {
        const next = { ...r, ...patch }
        if (this.clash(next, r)) return fail(pgError(`duplicate key value violates unique constraint on "${this.table}"`, '23505'), 409)
        Object.assign(r, patch)
        if (this.table === 'people' || this.table === 'applications' || this.table === 'sales_records' || this.table === 'requests') r.updated_at = now()
      }
    } else {
      written = this.matches()
      db[this.table] = rows(this.table).filter(r => !written.includes(r))
      this.cascade(this.table, written, touched)
    }

    /* products_pipeline: a new product gets its own pipeline */
    if (this.table === 'products' && this.op === 'insert') for (const p of written) {
      const pid = String(p.id)
      if (rows('sales_pipelines').some(x => x.id === pid)) continue
      const made = pipelineRows(pid, String(p.name), String(p.colour), pid, 100 + Number(p.sort ?? 0))
      rows('sales_pipelines').push(made.pipeline); rows('sales_stages').push(...made.stages); rows('sales_statuses').push(...made.statuses)
      touched.add('sales_pipelines'); touched.add('sales_stages'); touched.add('sales_statuses')
    }
    if (AUDITED.has(this.table) && written.length) {
      audit(this.table, this.op === 'upsert' ? 'update' : this.op, written, DEMO_PERSON)
      touched.add('product_audit')
    }
    save()
    changed(touched)
    return this.returning ? this.shape(written) : ok(null, this.op === 'insert' ? 201 : 204)
  }
}

/* ------------------------------------------------------------------ server functions */
/* product-admin: the live connector. In the demo it answers as a healthy product would, and writes
   its calls to the audit log like the real function. */
function productAdmin(b: Record<string, string>) {
  const p = rows('products').find(x => x.id === b.product)
  if (!p) return { data: null, error: new Error('No such product.') }
  if (p.connector === 'none') return { data: { ok: false, message: `${p.name} has no connector yet.` }, error: null }
  const users = rows('product_users').filter(u => u.product_id === p.id)
  const msg: Record<string, string> = {
    health: `${p.name} answered in 84 ms (demo).`,
    sync_users: `${users.length} users checked against ${p.name}; nothing new (demo).`,
    suspend_user: `Suspended in ${p.name} (demo).`, restore_user: `Restored in ${p.name} (demo).`,
    reset_password: `${p.name} sent a reset link (demo).`, usage: `Usage read from ${p.name} (demo).`,
  }
  if (!msg[b.action]) return { data: null, error: new Error(`Unknown action ${b.action}`) }
  if (b.action !== 'health') {
    rows('product_audit').push({ id: 1 + Math.max(0, ...rows('product_audit').map(a => Number(a.id) || 0)), at: now(), actor_id: DEMO_PERSON, product_id: p.id,
      action: `connector.${b.action === 'sync_users' ? 'sync' : b.action.replace('_user', '').replace('reset_password', 'reset')}`, target: String(b.user ?? p.name), detail: { ...b } })
    save(); changed(new Set(['product_audit']))
  }
  return { data: { ok: true, message: msg[b.action] }, error: null }
}

const me = () => DEMO_PERSON

/* public.spin(): one spin per five OB or Fish closes, prize drawn here, as in the migration. */
function spin(): Result {
  const earned = Math.floor(rows('deals').filter(d => d.person_id === me() && (d.type === 'OB' || d.type === 'Fish')).length / 5)
  const used = rows('spins').filter(s => s.person_id === me()).length
  if (earned - used <= 0) return fail(pgError('No spins left'))
  const prizes = ['5 JOD', 'Extra 15 min break', '10 JOD', '25 JOD', '15 JOD', 'Lunch on the house', '20 JOD', '50 JOD']
  const prize = prizes[Math.floor(Math.random() * prizes.length)]
  rows('spins').push({ id: uuid(), person_id: me(), prize, created_at: now() })
  save(); changed(['spins'])
  return ok(prize)
}

/* public.leave_group(gid): out of the group; the last one out closes it. */
function leaveGroup(gid: string): Result {
  const g = rows('chat_groups').find(x => x.id === gid)
  if (!g || !(g.members as string[]).includes(me())) return fail(pgError('Not in that group'))
  g.members = (g.members as string[]).filter(x => x !== me())
  if (!(g.members as string[]).length) db.chat_groups = rows('chat_groups').filter(x => x !== g)
  save(); changed(['chat_groups'])
  return ok(null)
}

/* The staff-admin edge function: logins are just profile rows here, and any password works. */
function staffAdmin(body: Record<string, string>) {
  const refuse = (message: string) => ({
    data: null,
    error: Object.assign(new Error('Edge Function returned a non-2xx status code'), { context: new Response(JSON.stringify({ error: message })) }),
  })
  const profiles = rows('profiles')
  const of = (pid: string) => profiles.find(p => p.person_id === pid)
  switch (body.action) {
    case 'list': return { data: { logins: profiles.map(p => ({ person_id: p.person_id, email: p.email })) }, error: null }
    case 'create': {
      const email = (body.email ?? '').trim().toLowerCase()
      if (!body.person_id) return refuse('Pick a person.')
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return refuse('That email does not look right.')
      if ((body.password ?? '').length < 12) return refuse('The password needs at least 12 characters.')
      if (of(body.person_id)) return refuse('This person already has a login.')
      if (profiles.some(p => p.email === email)) return refuse('That email already has a login.')
      profiles.push({ user_id: uuid(), person_id: body.person_id, email, must_change_password: true, created_at: now() })
      save()
      return { data: { ok: true, email }, error: null }
    }
    case 'reset':
      if ((body.password ?? '').length < 12) return refuse('The password needs at least 12 characters.')
      if (!of(body.person_id)) return refuse('This person has no login.')
      Object.assign(of(body.person_id)!, { must_change_password: true }); save(); changed(['profiles'])
      return { data: { ok: true }, error: null }
    case 'suspend':
    case 'unsuspend': {
      const prof = of(body.person_id)
      if (!prof) return refuse('This person has no login.')
      if (prof.person_id === me()) return refuse('You cannot suspend yourself.')
      const on = body.action === 'suspend'
      Object.assign(prof, { status: on ? 'suspended' : 'active', suspended_reason: on ? (body.reason ?? '').slice(0, 300) : '', suspended_at: on ? now() : null })
      save(); changed(['profiles'])
      return { data: { ok: true }, error: null }
    }
    case 'reset-2fa': return { data: { ok: true }, error: null }
    case 'remove': {
      const prof = of(body.person_id)
      if (!prof) return refuse('This person has no login.')
      if (prof.person_id === me()) return refuse('You cannot remove your own login.')
      db.profiles = profiles.filter(p => p !== prof)
      save()
      return { data: { ok: true }, error: null }
    }
  }
  return refuse('Unknown action')
}

/* ------------------------------------------------------------------ auth */
const USER = { id: 'demo-user', aud: 'authenticated', role: 'authenticated', email: 'demo@esmnt.test', app_metadata: {}, user_metadata: {}, created_at: now() }
const SESSION = { access_token: 'demo', refresh_token: 'demo', token_type: 'bearer', expires_in: 86_400, expires_at: 9_999_999_999, user: USER }
let session: typeof SESSION | null = SESSION    // signed in on every load; "Sign out" works until the next reload
const authListeners = new Set<(event: string, s: typeof SESSION | null) => void>()
const announce = (event: string) => authListeners.forEach(fn => fn(event, session))

const auth = {
  getSession: async () => ({ data: { session }, error: null }),
  getUser: async () => ({ data: { user: session?.user ?? null }, error: null }),
  onAuthStateChange(fn: (event: string, s: typeof SESSION | null) => void) {
    authListeners.add(fn)
    return { data: { subscription: { unsubscribe: () => { authListeners.delete(fn) } } } }
  },
  async signInWithPassword(_creds: { email: string; password: string }) {   // any email and password will do
    session = SESSION; announce('SIGNED_IN')
    return { data: { session, user: USER }, error: null }
  },
  async signOut() { session = null; announce('SIGNED_OUT'); return { error: null } },
  async updateUser(_patch: unknown) { return { data: { user: USER }, error: null } },
}

/* ------------------------------------------------------------------ the client */
/* ------------------------------------------------------------------ storage */
/* Uploaded files (interview recordings) are kept in this browser's IndexedDB, so they survive
   a reload like the rows do; ?demo-reset does not clear them, but nothing points at them. A
   "signed link" is a blob: URL to the stored file. */
const FILES_DB = 'quasar-demo-files'
function files(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const req = indexedDB.open(FILES_DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore('files')
    req.onsuccess = () => ok(req.result)
    req.onerror = () => no(req.error)
  })
}
async function fileOp<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await files()
  return new Promise((ok, no) => {
    const req = fn(d.transaction('files', mode).objectStore('files'))
    req.onsuccess = () => ok(req.result)
    req.onerror = () => no(req.error)
  })
}
const links = new Map<string, string>()
const storageErr = (message: string) => ({ data: null, error: Object.assign(new Error(message), { statusCode: '400' }) })
const storage = {
  from: (bucket: string) => ({
    async upload(path: string, file: Blob, _o?: { contentType?: string; upsert?: boolean }) {
      // uploads take a moment in real life too, longer for a big file
      await lag('write'); if (lagOn) await new Promise(r => setTimeout(r, Math.min(1500, file.size / 20000)))
      if (failNext) { failNext = false; return storageErr('Demo: this upload was made to fail on purpose.') }
      if (file.size > 200 * 1024 * 1024) return storageErr('The file is larger than 200 MB.')
      try { await fileOp('readwrite', s => s.put(file, `${bucket}/${path}`)) } catch (e) { return storageErr(`Could not store the file: ${(e as Error).message}`) }
      return { data: { path, fullPath: `${bucket}/${path}` }, error: null }
    },
    async createSignedUrl(path: string, _seconds: number) {
      const key = `${bucket}/${path}`
      if (!links.has(key)) {
        const blob = await fileOp<Blob | undefined>('readonly', s => s.get(key)).catch(() => undefined)
        if (!blob) return storageErr('That recording is not on this device.')
        links.set(key, URL.createObjectURL(blob))
      }
      return { data: { signedUrl: links.get(key)! }, error: null }
    },
    async remove(paths: string[]) {
      await lag('write')
      for (const p of paths) {
        const key = `${bucket}/${p}`
        await fileOp('readwrite', s => s.delete(key)).catch(() => undefined)
        const url = links.get(key); if (url) { URL.revokeObjectURL(url); links.delete(key) }
      }
      return { data: paths.map(name => ({ name })), error: null }
    },
  }),
}

const fake = {
  storage,
  from: (table: string) => new Query(table),
  rpc: async (fn: string, args?: Record<string, string>) => {
    await lag('write')
    if (fn === 'leave_group') return leaveGroup(args?.gid ?? '')
    return fn === 'spin' ? spin() : fail(pgError(`Unknown function ${fn}`))
  },
  functions: {
    invoke: async (name: string, o?: { body?: Record<string, string> }) => {
      await lag('write')
      if (name === 'product-admin') return productAdmin(o?.body ?? {})
      return name === 'staff-admin' ? staffAdmin(o?.body ?? {}) : { data: null, error: new Error(`Unknown function ${name}`) }
    },
  },
  channel: (_name: string) => new Channel(),
  removeChannel: async (ch: Channel) => ch.unsubscribe(),
  auth,
}

export const fakeSupabase = fake as unknown as SupabaseClient
