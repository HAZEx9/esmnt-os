// Quasar · designed and built by Haze
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useLive } from './realtime'
import { optimistic, tempId } from '../lib/optimistic'
import { peopleKey, staffAdmin } from './people'
import type { Person } from '../domain/people'

/* Admin › Users: roles (a set of pages and powers), and each login's role, overrides, device
   rule and status. See supabase/migrations/20261028110000_user_management.sql for what the
   database enforces (suspension, powers) and what the app does (pages, device). */

export type Power = 'full' | 'supervise' | 'payroll' | 'users' | 'announce' | 'books' | 'products' | 'product_admin' | 'billing'
export const POWERS: { id: Power; name: string; detail: string }[] = [
  { id: 'full', name: 'Run the floor', detail: 'Approve and correct time, manage people, desks, tickets and recruitment.' },
  { id: 'supervise', name: 'Supervise', detail: 'Lead a team: decide leave, record warnings, set Training and Meeting.' },
  { id: 'payroll', name: 'File pay', detail: 'File payroll and commission.' },
  { id: 'users', name: 'Manage users', detail: 'Add, suspend and remove logins; change roles and permissions.' },
  { id: 'announce', name: 'Post announcements', detail: 'Write announcements with pictures, video and files. Only an owner can give or take this.' },
  { id: 'books', name: 'Keep the books', detail: 'See and change the P&L, money out, dividends and bank withdrawals. Only an owner can give or take this.' },
  { id: 'products', name: 'See products', detail: 'Open the Products group: the portfolio, customers, support tickets, releases and status.' },
  { id: 'product_admin', name: 'Run products', detail: 'Change product users, feature flags, releases and incidents, and work support tickets. Every change is written to the audit log.' },
  { id: 'billing', name: 'Handle billing', detail: 'See and change plans, subscriptions and SaaS revenue. Only an owner can give or take this.' },
]
export type Device = 'any' | 'mobile' | 'desktop'
export const DEVICES: { id: Device; name: string }[] = [
  { id: 'any', name: 'Any device' }, { id: 'desktop', name: 'Computer only' }, { id: 'mobile', name: 'Phone only' },
]

export interface Role { id: string; name: string; description: string; pages: string[]; powers: Power[]; sort: number }
export interface Profile {
  user_id: string; person_id: string; email: string | null
  role_id: string | null; status: 'active' | 'suspended'; suspended_reason: string; suspended_at: string | null
  device: Device; extra_pages: string[]; removed_pages: string[]; extra_powers: Power[]; removed_powers: Power[]
  /** given a password by someone else: must pick their own at the next sign-in */
  must_change_password?: boolean
}

export const rolesKey = ['roles'] as const
export const profilesKey = ['profiles'] as const
const fail = (error: { message: string } | null) => { if (error) throw new Error(error.message) }

/** a profile with every field present, whatever an older row or the demo stored */
export const fullProfile = (p: Partial<Profile> & Pick<Profile, 'user_id' | 'person_id'>): Profile => ({
  email: null, role_id: null, status: 'active', suspended_reason: '', suspended_at: null, device: 'any',
  extra_pages: [], removed_pages: [], extra_powers: [], removed_powers: [], ...p,
})

export function useRoles(enabled = true) {
  useLive(['roles'], rolesKey, enabled)
  return useQuery({
    queryKey: rolesKey,
    enabled,
    queryFn: async (): Promise<Role[]> => {
      const { data, error } = await supabase.from('roles').select('*').order('sort')
      if (error) throw error
      return data as Role[]
    },
  })
}

/** every login, for whoever manages users */
export function useProfiles(enabled: boolean) {
  useLive(['profiles'], profilesKey, enabled)
  return useQuery({
    queryKey: profilesKey,
    enabled,
    queryFn: async (): Promise<Profile[]> => {
      const { data, error } = await supabase.from('profiles').select('*')
      if (error) throw error
      return (data as Profile[]).map(fullProfile)
    },
  })
}

/** pages that changed address: a role saved with the old one opens the new one */
const MOVED: Record<string, string> = { '/sales/website': '/hr/website' }

/** what a role, with one login's overrides, adds up to */
export function effective(role: Role | undefined, p: Pick<Profile, 'extra_pages' | 'removed_pages' | 'extra_powers' | 'removed_powers'>) {
  const pages = new Set([...(role?.pages ?? []), ...p.extra_pages].filter(x => !p.removed_pages.includes(x)).map(x => MOVED[x] ?? x))
  const powers = new Set([...(role?.powers ?? []), ...p.extra_powers].filter(x => !p.removed_powers.includes(x as Power))) as Set<Power>
  return { pages, powers }
}

/** a temporary password, read aloud or pasted once: no look-alike letters, 14 long */
export function tempPassword() {
  const abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from(crypto.getRandomValues(new Uint32Array(14)), n => abc[n % abc.length]).join('')
}

function slug(name: string) { return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'role' }

export function useUserAdmin() {
  const qc = useQueryClient()
  const refreshLogins = () => qc.invalidateQueries({ queryKey: ['logins'] })
  return {
    async updateProfile(userId: string, patch: Partial<Omit<Profile, 'user_id' | 'person_id' | 'email'>>) {
      await optimistic<Profile[]>(qc, profilesKey, l => l.map(p => (p.user_id === userId ? { ...p, ...patch } : p)),
        async () => fail((await supabase.from('profiles').update(patch).eq('user_id', userId)).error))
    },
    async suspend(personId: string, reason: string) {
      await optimistic<Profile[]>(qc, profilesKey, l => l.map(p => (p.person_id === personId ? { ...p, status: 'suspended', suspended_reason: reason, suspended_at: new Date().toISOString() } : p)),
        () => staffAdmin({ action: 'suspend', person_id: personId, reason }))
    },
    async unsuspend(personId: string) {
      await optimistic<Profile[]>(qc, profilesKey, l => l.map(p => (p.person_id === personId ? { ...p, status: 'active', suspended_reason: '', suspended_at: null } : p)),
        () => staffAdmin({ action: 'unsuspend', person_id: personId }))
    },
    /** a new login for a person, with a temporary password they must replace at first sign-in */
    async createLogin(personId: string, email: string, roleId: string | null, device: Device): Promise<string> {
      const password = tempPassword()
      await staffAdmin({ action: 'create', person_id: personId, email, password })
      await qc.invalidateQueries({ queryKey: profilesKey })
      const made = (qc.getQueryData<Profile[]>(profilesKey) ?? []).find(p => p.person_id === personId)
        ?? ((await supabase.from('profiles').select('*').eq('person_id', personId).maybeSingle()).data as Profile | null)
      if (made && (roleId || device !== 'any')) await this.updateProfile(made.user_id, { role_id: roleId, device })
      refreshLogins()
      return password
    },
    /** a new temporary password: signs them out everywhere and asks for their own at next sign-in */
    async resetPassword(personId: string): Promise<string> {
      const password = tempPassword()
      await staffAdmin({ action: 'reset', person_id: personId, password })
      await qc.invalidateQueries({ queryKey: profilesKey })
      return password
    },
    /** lost phone: clears their authenticator and signs them out; they set a new one up at next sign-in */
    async resetTwoStep(personId: string) {
      await staffAdmin({ action: 'reset-2fa', person_id: personId })
    },
    /** someone not in Quasar yet: a person record first, so the login has someone to belong to */
    async addPerson(name: string, title: string, email: string, alias = ''): Promise<string> {
      const list = qc.getQueryData<Person[]>(peopleKey) ?? []
      const shown = alias.trim() || name
      const base = /[a-z0-9]/i.test(shown) ? slug(shown) : 'person'
      let id = base, i = 2
      while (list.some(p => p.id === id)) id = `${base}-${i++}`
      fail((await supabase.from('people').insert({ id, name, alias: alias.trim() || null, title: title || null, email: email || null, shift_id: 'a' })).error)
      await qc.invalidateQueries({ queryKey: peopleKey })
      return id
    },
    async removeLogin(personId: string) {
      await optimistic<Profile[]>(qc, profilesKey, l => l.filter(p => p.person_id !== personId),
        () => staffAdmin({ action: 'remove', person_id: personId }))
      refreshLogins()
    },

    /* ---- roles ---- */
    async addRole(name: string, copyOf?: Role): Promise<string> {
      const list = qc.getQueryData<Role[]>(rolesKey) ?? []
      let id = slug(name), i = 2
      while (list.some(r => r.id === id)) id = `${slug(name)}-${i++}`
      const row: Role = { id, name, description: copyOf?.description ?? '', pages: copyOf?.pages ?? ['/ops/today'], powers: copyOf?.powers ?? [], sort: Math.max(0, ...list.map(r => r.sort)) + 1 }
      await optimistic<Role[]>(qc, rolesKey, l => [...l, row], async () => fail((await supabase.from('roles').insert(row)).error))
      return id
    },
    async updateRole(id: string, patch: Partial<Omit<Role, 'id' | 'sort'>>) {
      await optimistic<Role[]>(qc, rolesKey, l => l.map(r => (r.id === id ? { ...r, ...patch } : r)),
        async () => fail((await supabase.from('roles').update(patch).eq('id', id)).error))
    },
    async removeRole(id: string) {
      await optimistic<Role[]>(qc, rolesKey, l => l.filter(r => r.id !== id),
        async () => fail((await supabase.from('roles').delete().eq('id', id)).error), [profilesKey])
    },
  }
}

export { tempId }
