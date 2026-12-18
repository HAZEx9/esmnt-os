// ESMNT OS · built on Quasar by Haze
/* Products: the SaaS back office. Types match supabase/migrations/20261217120000_products.sql;
   the sums here (MRR, health, renewals) are pure so they can be tested. */

export type ProductStatus = 'live' | 'beta' | 'building' | 'paused' | 'sunset'
export interface Product {
  id: string; name: string; tagline: string; category: string; status: ProductStatus
  url: string; admin_url: string; colour: string; version: string
  stack: 'supabase' | 'gcp' | 'hostinger' | 'other'; connector: 'none' | 'supabase' | 'api'
  owner_id: string | null; launched_on: string | null; domain_expires: string | null; ssl_expires: string | null
  notes: string; sort: number; created_at: string; updated_at: string
}
export type Health = 'good' | 'watch' | 'risk'
export interface Customer {
  id: string; name: string; domain: string; country: string; contact_name: string; contact_email: string
  owner_id: string | null; health: Health; notes: string; created_at: string
}
export interface Plan {
  id: string; product_id: string; name: string; price_usd: number; billing: 'month' | 'year' | 'once' | 'custom'
  seats: number | null; features: string[]; active: boolean; sort: number
}
export type SubStatus = 'trial' | 'active' | 'past_due' | 'paused' | 'cancelled'
export interface Subscription {
  id: string; customer_id: string; product_id: string; plan_id: string | null; status: SubStatus; seats: number
  mrr_usd: number; started_on: string; renews_on: string | null; trial_ends: string | null; cancelled_on: string | null
  external_ref: string; created_at: string
}
export interface ProductUser {
  id: string; product_id: string; customer_id: string | null; external_id: string; name: string; email: string
  role: string; status: 'active' | 'invited' | 'suspended'; last_seen_at: string | null; created_at: string
}
export type Rollout = 'off' | 'all' | 'plans' | 'customers'
export interface Flag {
  id: string; product_id: string; key: string; description: string; rollout: Rollout
  plan_ids: string[]; customer_ids: string[]; updated_by: string | null; updated_at: string
}
export type TicketPriority = 'low' | 'normal' | 'high' | 'urgent'
export type SupportStatus = 'open' | 'pending' | 'solved' | 'closed'
export interface SupportTicket {
  id: string; ref: number; product_id: string; customer_id: string | null; requester_email: string
  subject: string; body: string; priority: TicketPriority; status: SupportStatus; assignee: string | null
  created_at: string; updated_at: string
}
export interface SupportReply { id: string; ticket_id: string; author_id: string | null; body: string; internal: boolean; created_at: string }
export interface Release {
  id: string; product_id: string; kind: 'release' | 'incident' | 'maintenance'; version: string; title: string; notes: string
  status: 'planned' | 'investigating' | 'monitoring' | 'done'; severity: 'minor' | 'major' | 'critical' | null
  happened_on: string; created_by: string | null; created_at: string
}
export interface AuditEntry { id: number; at: string; actor_id: string | null; product_id: string | null; action: string; target: string; detail: Record<string, unknown> }

export const STATUS_NAMES: Record<ProductStatus, string> = { live: 'Live', beta: 'Beta', building: 'Building', paused: 'Paused', sunset: 'Sunset' }
export const SUB_NAMES: Record<SubStatus, string> = { trial: 'Trial', active: 'Active', past_due: 'Past due', paused: 'Paused', cancelled: 'Cancelled' }
export const HEALTH_NAMES: Record<Health, string> = { good: 'Healthy', watch: 'Watch', risk: 'At risk' }
export const PRIORITY_NAMES: Record<TicketPriority, string> = { low: 'Low', normal: 'Normal', high: 'High', urgent: 'Urgent' }
export const SUPPORT_NAMES: Record<SupportStatus, string> = { open: 'Open', pending: 'Waiting on customer', solved: 'Solved', closed: 'Closed' }
export const ROLLOUT_NAMES: Record<Rollout, string> = { off: 'Off', all: 'Everyone', plans: 'Some plans', customers: 'Some customers' }
export const KIND_NAMES: Record<Release['kind'], string> = { release: 'Release', incident: 'Incident', maintenance: 'Maintenance' }

/** subscriptions that bring money in now (trials and cancelled ones do not) */
export const paying = (s: Subscription) => s.status === 'active' || s.status === 'past_due'

/** monthly recurring revenue, in dollars, of the paying subscriptions given */
export function mrr(subs: Subscription[]) {
  return Math.round(subs.filter(paying).reduce((t, s) => t + Number(s.mrr_usd), 0) * 100) / 100
}

/** what a plan is worth a month for a number of seats (yearly plans spread over twelve months) */
export function planMonthly(p: Pick<Plan, 'price_usd' | 'billing'>, seats = 1) {
  const per = p.billing === 'year' ? Number(p.price_usd) / 12 : p.billing === 'month' ? Number(p.price_usd) : 0
  return Math.round(per * Math.max(seats, 1) * 100) / 100
}

/** days from today (yyyy-mm-dd) to a date; negative once it has passed */
export function daysUntil(day: string | null, today: string) {
  if (!day) return null
  return Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
}

/** subscriptions renewing (or trials ending) within `within` days of today */
export function dueSoon(subs: Subscription[], today: string, within = 30) {
  return subs.filter(s => {
    if (s.status === 'cancelled') return false
    const d = daysUntil(s.status === 'trial' ? s.trial_ends : s.renews_on, today)
    return d !== null && d >= 0 && d <= within
  }).sort((a, b) => (a.status === 'trial' ? a.trial_ends ?? '' : a.renews_on ?? '').localeCompare(b.status === 'trial' ? b.trial_ends ?? '' : b.renews_on ?? ''))
}

/** a customer's health, read from what they pay and what they raise: past-due money or an urgent open
    ticket is a risk; a high open ticket or a trial ending inside a week is worth watching */
export function suggestedHealth(customerId: string, subs: Subscription[], tickets: SupportTicket[], today: string): Health {
  const mine = subs.filter(s => s.customer_id === customerId)
  const open = tickets.filter(t => t.customer_id === customerId && (t.status === 'open' || t.status === 'pending'))
  if (mine.some(s => s.status === 'past_due') || open.some(t => t.priority === 'urgent')) return 'risk'
  const trialEnding = mine.some(s => s.status === 'trial' && (daysUntil(s.trial_ends, today) ?? 99) <= 7)
  if (trialEnding || open.some(t => t.priority === 'high')) return 'watch'
  return 'good'
}

/** whether a flag is on for one customer on one plan */
export function flagOn(f: Pick<Flag, 'rollout' | 'plan_ids' | 'customer_ids'>, customerId: string | null, planId: string | null) {
  if (f.rollout === 'all') return true
  if (f.rollout === 'plans') return !!planId && f.plan_ids.includes(planId)
  if (f.rollout === 'customers') return !!customerId && f.customer_ids.includes(customerId)
  return false
}

/** open support first, the most urgent and oldest at the top */
export function sortSupport(list: SupportTicket[]) {
  const pr: Record<TicketPriority, number> = { urgent: 0, high: 1, normal: 2, low: 3 }
  const st: Record<SupportStatus, number> = { open: 0, pending: 1, solved: 2, closed: 3 }
  return [...list].sort((a, b) => st[a.status] - st[b.status] || pr[a.priority] - pr[b.priority] || a.created_at.localeCompare(b.created_at))
}

/** a plain sentence for an audit row: "subscriptions.update" → "Changed a subscription" */
export function auditSentence(action: string) {
  const [table, op] = action.split('.')
  const noun: Record<string, string> = {
    products: 'product', plans: 'plan', subscriptions: 'subscription', product_users: 'product user',
    feature_flags: 'feature flag', support_tickets: 'support ticket', releases: 'release', customers: 'customer',
    connector: 'connector call',
  }
  const verb: Record<string, string> = { insert: 'Added', update: 'Changed', delete: 'Removed', suspend: 'Suspended', restore: 'Restored', sync: 'Synced', invite: 'Invited' }
  const n = noun[table] ?? table
  return `${verb[op] ?? op ?? 'Did'} ${/^[aeiou]/.test(n) ? 'an' : 'a'} ${n}`
}

export const usd0 = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`

/* ---- product teams (20261217130000_product_teams_and_pipelines.sql) ---- */
export type TeamRole = 'lead' | 'sales' | 'support' | 'dev' | 'member'
export interface TeamMember { product_id: string; person_id: string; role: TeamRole; added_by: string | null; added_at: string }
export const TEAM_ROLES: { id: TeamRole; name: string }[] = [
  { id: 'lead', name: 'Lead' }, { id: 'sales', name: 'Sales' }, { id: 'support', name: 'Support' }, { id: 'dev', name: 'Dev' }, { id: 'member', name: 'Member' },
]
export const TEAM_ROLE_NAMES = Object.fromEntries(TEAM_ROLES.map(r => [r.id, r.name])) as Record<TeamRole, string>
/** the products a person is on, leads first */
export const productsOf = (team: TeamMember[], person: string | null | undefined) =>
  team.filter(t => t.person_id === person).sort((a, b) => Number(b.role === 'lead') - Number(a.role === 'lead')).map(t => t.product_id)
