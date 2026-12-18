// ESMNT OS · built on Quasar by Haze
import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useLive } from './realtime'
import { optimistic, tempId } from '../lib/optimistic'
import type { AuditEntry, Customer, Flag, Plan, Product, ProductUser, Release, Subscription, SupportReply, SupportTicket, TeamMember, TeamRole } from '../domain/products'

/* Products: one hook per table, kept live. The database decides who sees what (see the
   migration): plans and subscriptions come back empty without the billing power, and the
   audit log without Run products or Handle billing. */

function fail(error: { message: string } | null) { if (error) throw new Error(error.message) }

function useTable<T>(table: string, order: string, ascending = true, enabled = true) {
  const key: QueryKey = ['products', table]
  useLive([table], key, enabled)
  return useQuery({
    queryKey: key,
    enabled,
    queryFn: async (): Promise<T[]> => {
      const { data, error } = await supabase.from(table).select('*').order(order, { ascending })
      if (error) throw error
      return (data ?? []) as T[]
    },
  })
}

export const useProducts = () => useTable<Product>('products', 'sort')
export const useCustomers = () => useTable<Customer>('customers', 'name')
export const usePlans = (enabled = true) => useTable<Plan>('plans', 'sort', true, enabled)
export const useSubscriptions = (enabled = true) => useTable<Subscription>('subscriptions', 'started_on', false, enabled)
export const useProductUsers = () => useTable<ProductUser>('product_users', 'created_at', false)
export const useFlags = () => useTable<Flag>('feature_flags', 'key')
export const useSupport = () => useTable<SupportTicket>('support_tickets', 'created_at', false)
export const useSupportReplies = () => useTable<SupportReply>('support_replies', 'created_at')
export const useReleases = () => useTable<Release>('releases', 'happened_on', false)
export const useAudit = (enabled = true) => useTable<AuditEntry>('product_audit', 'at', false, enabled)

export const useTeam = () => useTable<TeamMember>('product_team', 'added_at')

const k = (t: string): QueryKey => ['products', t]
const now = () => new Date().toISOString()

/** inserts, updates and deletes for any product table, shown at once and rolled back on refusal */
export function useProductAdmin() {
  const qc = useQueryClient()
  const audit = k('product_audit')
  return {
    async add<T extends { id?: string }>(table: string, row: Partial<T>) {
      await optimistic<T[]>(qc, k(table), l => [{ id: tempId(), created_at: now(), ...row } as unknown as T, ...l],
        async () => fail((await supabase.from(table).insert(row as Record<string, unknown>)).error), [audit])
    },
    async change<T extends { id: string }>(table: string, id: string, patch: Partial<T>) {
      await optimistic<T[]>(qc, k(table), l => l.map(x => (x.id === id ? { ...x, ...patch } : x)),
        async () => fail((await supabase.from(table).update(patch as Record<string, unknown>).eq('id', id)).error), [audit])
    },
    async remove<T extends { id: string }>(table: string, id: string) {
      await optimistic<T[]>(qc, k(table), l => l.filter(x => x.id !== id),
        async () => fail((await supabase.from(table).delete().eq('id', id)).error), [audit])
    },
  }
}

/** put someone on a product's team with a role, change it, or take them off (role null) */
export function useTeamAdmin() {
  const qc = useQueryClient()
  return async (product_id: string, person_id: string, role: TeamRole | null, by: string | null) => {
    const same = (t: TeamMember) => t.product_id === product_id && t.person_id === person_id
    await optimistic<TeamMember[]>(qc, k('product_team'),
      l => role ? [...l.filter(t => !same(t)), { product_id, person_id, role, added_by: by, added_at: l.find(same)?.added_at ?? now() }] : l.filter(t => !same(t)),
      async () => fail(role
        ? (await supabase.from('product_team').upsert({ product_id, person_id, role, added_by: by }, { onConflict: 'product_id,person_id' })).error
        : (await supabase.from('product_team').delete().eq('product_id', product_id).eq('person_id', person_id)).error),
      [k('products'), ['sales-pipelines'], ['my-products']])
  }
}

/* The live connector. A product with a connector is reached through the product-admin edge
   function, which holds that product's admin key as a secret and writes every call to the audit
   log; the browser never sees the key. */
export type ConnectorAction = 'health' | 'sync_users' | 'suspend_user' | 'restore_user' | 'reset_password' | 'usage' | 'pause_org' | 'resume_org'
export async function callConnector(product: string, action: ConnectorAction, args: Record<string, unknown> = {}) {
  const { data, error } = await supabase.functions.invoke('product-admin', { body: { product, action, ...args } })
  if (error) throw new Error(error.message)
  return data as { ok: boolean; message?: string; [k: string]: unknown }
}
