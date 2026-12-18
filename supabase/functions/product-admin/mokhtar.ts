// ESMNT OS · built on Quasar by Haze
/* Mokhtar: a Supabase project (auth, Postgres with RLS, storage) behind a Next.js app. Mokhtar has
   no admin API, so this talks to its Supabase directly with the service role key:
     - people are auth.users; their company and role are in public.memberships
       (owner, admin, member, viewer); companies are public.organizations
     - suspending a person bans them in Supabase Auth (they are signed out at their next refresh)
     - pausing a company sets organizations.disabled, as Mokhtar's own staff portal does
     - a password reset sends Mokhtar's own reset email; staff never see or set passwords
   The column names below are the ones Mokhtar's schema uses as described; if a query fails the
   message says which table, so it is quick to correct. */
import { createClient, type SupabaseClient, type User } from 'jsr:@supabase/supabase-js@2'
import type { Adapter, Reply } from './types.ts'

const T = {
  memberships: { table: 'memberships', user: 'user_id', org: 'organization_id', role: 'role' },
  organizations: { table: 'organizations', id: 'id', name: 'name', disabled: 'disabled' },
}
const RANK: Record<string, number> = { owner: 4, admin: 3, member: 2, viewer: 1 }
const FOREVER = '876000h'   // about a hundred years: Supabase's way of saying "until lifted"

function client(): SupabaseClient {
  const url = Deno.env.get('MOKHTAR_SUPABASE_URL'), key = Deno.env.get('MOKHTAR_SERVICE_ROLE_KEY')
  if (!url || !key) throw new Error('Mokhtar is not connected yet: set MOKHTAR_SUPABASE_URL and MOKHTAR_SERVICE_ROLE_KEY in this function\'s secrets.')
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

async function allUsers(m: SupabaseClient): Promise<User[]> {
  const out: User[] = []
  for (let page = 1; page < 200; page++) {
    const { data, error } = await m.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw new Error(`Mokhtar sign-in list: ${error.message}`)
    out.push(...data.users)
    if (data.users.length < 1000) break
  }
  return out
}

const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
/** a Mokhtar user id from what ESMNT OS holds: the id itself, or an email */
async function userId(m: SupabaseClient, who: string): Promise<{ id: string; email: string }> {
  if (!who) throw new Error('Say which user.')
  if (isUuid(who)) {
    const { data, error } = await m.auth.admin.getUserById(who)
    if (error || !data.user) throw new Error('No such user in Mokhtar.')
    return { id: data.user.id, email: data.user.email ?? '' }
  }
  const hit = (await allUsers(m)).find(u => (u.email ?? '').toLowerCase() === who.toLowerCase())
  if (!hit) throw new Error(`No Mokhtar user with the email ${who}.`)
  return { id: hit.id, email: hit.email ?? '' }
}

const banned = (u: User) => !!(u as User & { banned_until?: string | null }).banned_until && Date.parse((u as User & { banned_until: string }).banned_until) > Date.now()

export const mokhtar: Adapter = async (action, body, { esmnt, product }): Promise<Reply> => {
  const m = client()
  switch (action) {
    case 'health': {
      const t0 = Date.now()
      const { error } = await m.auth.admin.listUsers({ page: 1, perPage: 1 })
      if (error) return { ok: false, message: `Mokhtar did not answer: ${error.message}` }
      const orgs = await m.from(T.organizations.table).select(T.organizations.id, { count: 'exact', head: true })
      const ms = Date.now() - t0
      return { ok: true, message: `Mokhtar answered in ${ms} ms${orgs.count != null ? `, ${orgs.count} companies` : ''}.`, ms }
    }

    case 'usage': {
      const since = new Date(Date.now() - 30 * 86400000).toISOString()
      const count = async (table: string, f?: (q: any) => any) => {   // eslint-disable-line @typescript-eslint/no-explicit-any
        let q = m.from(table).select('*', { count: 'exact', head: true })
        if (f) q = f(q)
        const { count, error } = await q
        return error ? null : count
      }
      const [companies, members, events, tickets, users] = await Promise.all([
        count(T.organizations.table), count(T.memberships.table),
        count('analytics_events', q => q.gte('created_at', since)), count('support_tickets'),
        allUsers(m).then(u => u.length).catch(() => null),
      ])
      return { ok: true, message: `${users ?? '?'} users in ${companies ?? '?'} companies.`, usage: { users, companies, members, events_30d: events, tickets } }
    }

    case 'sync_users': {
      const users = await allUsers(m)
      const mem = await m.from(T.memberships.table).select(`${T.memberships.user}, ${T.memberships.org}, ${T.memberships.role}`)
      if (mem.error) throw new Error(`Mokhtar ${T.memberships.table}: ${mem.error.message}`)
      const orgs = await m.from(T.organizations.table).select(`${T.organizations.id}, ${T.organizations.name}`)
      if (orgs.error) throw new Error(`Mokhtar ${T.organizations.table}: ${orgs.error.message}`)
      type Row = Record<string, string>
      const memRows = (mem.data ?? []) as unknown as Row[], orgRows = (orgs.data ?? []) as unknown as Row[]

      /* each Mokhtar company becomes (or matches, by name) an ESMNT OS customer */
      const { data: known } = await esmnt.from('customers').select('id, name')
      const byName = new Map((known ?? []).map(c => [String(c.name).trim().toLowerCase(), String(c.id)]))
      const customerOf = new Map<string, string>()
      let newCustomers = 0
      for (const o of orgRows) {
        const name = String(o[T.organizations.name] ?? '').trim()
        if (!name) continue
        let id = byName.get(name.toLowerCase())
        if (!id) {
          const ins = await esmnt.from('customers').insert({ name, notes: 'Added by the Mokhtar sync.' }).select('id').single()
          if (ins.error) throw new Error(`ESMNT OS customers: ${ins.error.message}`)
          id = String(ins.data.id); byName.set(name.toLowerCase(), id); newCustomers++
        }
        customerOf.set(String(o[T.organizations.id]), id)
      }

      /* a person's highest role across their companies, and the company it is in */
      const best = new Map<string, Row>()
      for (const r of memRows) {
        const u = String(r[T.memberships.user]), prev = best.get(u)
        if (!prev || (RANK[r[T.memberships.role]] ?? 0) > (RANK[prev[T.memberships.role]] ?? 0)) best.set(u, r)
      }
      const rows = users.filter(u => u.email).map(u => {
        const b = best.get(u.id)
        const meta = (u.user_metadata ?? {}) as Record<string, unknown>
        return {
          product_id: product, external_id: u.id, email: u.email!.toLowerCase(),
          name: String(meta.full_name ?? meta.name ?? ''),
          role: b ? String(b[T.memberships.role]) : 'member',
          status: banned(u) ? 'suspended' : !u.last_sign_in_at && u.invited_at ? 'invited' : 'active',
          last_seen_at: u.last_sign_in_at ?? null,
          customer_id: b ? customerOf.get(String(b[T.memberships.org])) ?? null : null,
        }
      })
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await esmnt.from('product_users').upsert(rows.slice(i, i + 500), { onConflict: 'product_id,email' })
        if (error) throw new Error(`ESMNT OS product users: ${error.message}`)
      }
      const { data: ours } = await esmnt.from('product_users').select('email').eq('product_id', product)
      const live = new Set(rows.map(r => r.email))
      const gone = (ours ?? []).filter(x => !live.has(String(x.email))).length
      return {
        ok: true,
        message: `${rows.length} Mokhtar users synced${newCustomers ? `, ${newCustomers} new customers` : ''}${gone ? `. ${gone} here are no longer in Mokhtar` : ''}.`,
        audit: { users: rows.length, new_customers: newCustomers, not_in_mokhtar: gone },
      }
    }

    case 'suspend_user':
    case 'restore_user': {
      const u = await userId(m, String(body.user ?? ''))
      const { error } = await m.auth.admin.updateUserById(u.id, { ban_duration: action === 'suspend_user' ? FOREVER : 'none' })
      if (error) return { ok: false, message: `Mokhtar refused: ${error.message}` }
      await esmnt.from('product_users').update({ status: action === 'suspend_user' ? 'suspended' : 'active' }).eq('product_id', product).eq('external_id', u.id)
      return { ok: true, message: action === 'suspend_user' ? `${u.email} can no longer sign in to Mokhtar.` : `${u.email} can sign in to Mokhtar again.`, audit: { user_id: u.id } }
    }

    case 'reset_password': {
      const u = await userId(m, String(body.user ?? ''))
      if (!u.email) return { ok: false, message: 'That user has no email.' }
      const redirectTo = Deno.env.get('MOKHTAR_RESET_REDIRECT') || undefined
      const { error } = await m.auth.resetPasswordForEmail(u.email, { redirectTo })
      if (error) return { ok: false, message: `Mokhtar could not send the reset: ${error.message}` }
      return { ok: true, message: `Mokhtar sent a reset link to ${u.email}.`, audit: { user_id: u.id } }
    }

    case 'pause_org':
    case 'resume_org': {
      const org = String(body.org ?? '')
      if (!org) return { ok: false, message: 'Say which company.' }
      const { data, error } = await m.from(T.organizations.table).update({ [T.organizations.disabled]: action === 'pause_org' })
        .eq(T.organizations.id, org).select(`${T.organizations.id}, ${T.organizations.name}`)
      if (error) return { ok: false, message: `Mokhtar refused: ${error.message}` }
      if (!data?.length) return { ok: false, message: 'No such company in Mokhtar.' }
      const name = String((data[0] as unknown as Record<string, string>)[T.organizations.name])
      return { ok: true, message: action === 'pause_org' ? `${name} is paused in Mokhtar.` : `${name} is running again in Mokhtar.` }
    }
  }
  return { ok: false, message: `Mokhtar does not do ${action}.` }
}
