// Quasar · designed and built by Haze
import type { Session } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'
import { usePhone } from './device'
import { SetPassword } from '../pages/SetPassword'
import { TwoStepSetup } from '../pages/TwoStep'
import { twoStep as twoStepAuth } from './twoStep'
import { usePeople } from '../data/people'
import { effective, fullProfile, useRoles, type Profile } from '../data/users'
import { byId, canFilePay, isActive, isOwner, isSupervisor, type Person } from '../domain/people'

/* Who is signed in, which person in HR that login belongs to, and what they may do. */
export interface Me {
  session: Session | null
  loading: boolean
  /** signed in, but the login is not linked to anyone in HR */
  unlinked: boolean
  person: Person | null
  /** active staff: the floor, the directory, every picker */
  people: Person[]
  /** everyone ever employed, for names on old records and the register */
  everyone: Person[]
  /** the products this person is on the team of */
  myProducts: string[]
  can: { owner: boolean; supervise: boolean; filePay: boolean; full: boolean; users: boolean; announce: boolean; books: boolean; products: boolean; productAdmin: boolean; billing: boolean }
  /** the pages this login may open; null means no role yet, so the older rules (the org chart) decide */
  pages: Set<string> | null
  /** this login's own row: role, status, device rule, overrides */
  profile: Profile | null
  /** why this login cannot use the app here, if it cannot */
  blocked: null | 'suspended' | 'phone-only' | 'computer-only'
  /** on a phone, where the app is clock in and out only */
  phone: boolean
  signOut: () => Promise<void>
}

const Ctx = createContext<Me | null>(null)
const DEMO = import.meta.env.VITE_DEMO === 'true'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined)
  const phone = usePhone()

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const uid = session?.user.id
  useEffect(() => {
    if (!uid) { setProfile(undefined); return }
    let live = true
    const load = () => supabase.from('profiles').select('*').eq('user_id', uid).maybeSingle()
      .then(({ data }) => { if (live) setProfile(data ? fullProfile(data as Profile) : null) })
    load()
    /* a role, device or suspension changed by an admin applies straight away */
    const ch = supabase.channel(`me-profile-${uid}`).on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, load).subscribe()
    return () => { live = false; supabase.removeChannel(ch) }
  }, [uid])

  const personId = profile === undefined ? undefined : profile?.person_id ?? null
  const active = profile?.status !== 'suspended'
  const people = usePeople(!!session && !!personId && active)
  const roles = useRoles(!!session && !!personId && active)
  const everyone = useMemo(() => people.data ?? [], [people.data])
  /* the product teams this person is on: they open those products without the See products power */
  const teams = useQuery({
    queryKey: ['my-products', personId], enabled: !!session && !!personId && active,
    queryFn: async () => {
      const { data, error } = await supabase.from('product_team').select('product_id').eq('person_id', personId!)
      if (error) return [] as string[]   // the table may not exist yet: no teams
      return (data ?? []).map(r => (r as { product_id: string }).product_id)
    },
  })
  const myProducts = useMemo(() => teams.data ?? [], [teams.data])
  const list = useMemo(() => everyone.filter(isActive), [everyone])

  const value = useMemo<Me>(() => {
    const id = personId ?? null
    const owner = isOwner(list, id)
    const role = profile?.role_id ? roles.data?.find(r => r.id === profile.role_id) : undefined
    /* a role decides once there is one; owners keep everything; no role means the org chart, as before */
    const eff = profile?.role_id && profile ? effective(role, profile) : null
    const can = eff
      ? { owner, full: owner || eff.powers.has('full'), supervise: owner || eff.powers.has('supervise'), filePay: owner || eff.powers.has('payroll'), users: owner || eff.powers.has('users'), announce: owner || eff.powers.has('announce'), books: owner || eff.powers.has('books'),
          products: owner || eff.powers.has('products') || eff.powers.has('product_admin') || eff.powers.has('billing'), productAdmin: owner || eff.powers.has('product_admin'), billing: owner || eff.powers.has('billing') }
      : { owner, supervise: isSupervisor(list, id), filePay: canFilePay(list, id), full: owner || byId(list, id)?.payroll === true, users: owner, announce: owner || isSupervisor(list, id), books: owner || byId(list, id)?.payroll === true, products: owner, productAdmin: owner, billing: owner }
    const blocked: Me['blocked'] = profile?.status === 'suspended' ? 'suspended'
      : profile?.device === 'mobile' && !phone ? 'phone-only'
      : profile?.device === 'desktop' && phone ? 'computer-only' : null
    return {
      session,
      loading: !ready || (!!session && (profile === undefined || (!!personId && active && (people.isLoading || (!!profile?.role_id && roles.isLoading))))),
      unlinked: !!session && profile === null,
      person: byId(everyone, id) ?? null,
      people: list,
      everyone,
      can,
      myProducts,
      pages: owner || !eff ? null : myProducts.length ? new Set([...eff.pages, '/products/portfolio']) : eff.pages,
      profile: profile ?? null,
      blocked,
      phone,
      signOut: async () => { await supabase.auth.signOut() },
    }
  }, [session, ready, profile, personId, active, people.isLoading, roles.isLoading, roles.data, list, everyone, phone, myProducts])

  /* a password someone else set must be replaced before anything else, and then every login
     needs two-step sign-in (the API refuses everything else without it) */
  const mustChange = !!session && profile?.must_change_password === true
  const [twoStepDone, setTwoStepDone] = useState(0)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const twoStep = useMemo(() => !!session && twoStepAuth.done(session), [session, twoStepDone])
  const needsTwoStep = !!session && !DEMO && !twoStep && profile !== undefined && profile !== null
  return <Ctx.Provider value={value}>{mustChange
    ? <SetPassword onDone={() => setProfile(p => p ? { ...p, must_change_password: false } : p)} />
    : needsTwoStep ? <TwoStepSetup onDone={() => setTwoStepDone(n => n + 1)} />
    : children}</Ctx.Provider>
}

export function useMe() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useMe outside AuthProvider')
  return v
}
