// ESMNT OS · built on Quasar by Haze
/* staff-admin: create, reset, suspend and remove staff logins, on Supabase Auth.
   The same rules as the Google Cloud gateway (gcp/api/server.mjs) had:
     - only supervisors and payroll (is_full_access) manage logins at all
     - an owner's login only an owner may touch, a user manager's only a user manager
     - suspend, unsuspend and reset-2fa: owners and user managers only, never yourself
     - passwords: 12 to 128 characters; a password someone else set must be changed at sign-in
   The caller's rights come from ESMNT OS's own database functions, asked as the caller, so a
   session without two-step (aal1) can do nothing here. Changes are logged to the function log.
   SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase. */
import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const send = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
const MIN_PASSWORD = 12
const weak = (pw: string) => pw.length < MIN_PASSWORD || pw.length > 128
const BANNED = '876000h'   // a hundred years: Supabase's way of saying "suspended"

function audit(actor: { id: string; email?: string }, action: string, detail: Record<string, unknown> = {}) {
  console.log(JSON.stringify({ audit: true, actor: actor.id, actorEmail: actor.email ?? null, action, ...detail }))
}
function oops(where: string, e: unknown) {
  console.error(JSON.stringify({ where, message: String((e as Error)?.message ?? e) }))
  return send(500, { error: 'Something went wrong on the server.' })
}

async function profileOf(svc: SupabaseClient, pid: string) {
  const { data } = await svc.from('profiles').select('user_id, email').eq('person_id', pid).maybeSingle()
  return data as { user_id: string; email: string } | null
}

/* Whose login the caller may change (see the header). */
async function mayTouch(svc: SupabaseClient, caller: { id: string }, manager: boolean, personId: string): Promise<string | null> {
  const { data: t } = await svc.from('people').select('owner').eq('id', personId).maybeSingle()
  if (!t) return 'There is no such person.'
  if (t.owner) {
    const { data: me } = await svc.from('profiles').select('people!inner(owner)').eq('user_id', caller.id).maybeSingle()
    if (!(me as { people?: { owner?: boolean } } | null)?.people?.owner) return "Only an owner can change an owner's login."
  }
  const { data: p } = await svc.from('profiles').select('role_id, extra_powers, removed_powers').eq('person_id', personId).maybeSingle()
  if (p) {
    const { data: r } = p.role_id ? await svc.from('roles').select('powers').eq('id', p.role_id).maybeSingle() : { data: null }
    const powers = new Set([...(r?.powers ?? []), ...(p.extra_powers ?? [])])
    for (const x of p.removed_powers ?? []) powers.delete(x)
    if (powers.has('users') && !manager) return "Only user managers can change a user manager's login."
  }
  return null
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return send(405, { error: 'POST only.' })
  const authz = req.headers.get('Authorization') ?? ''
  if (!authz.startsWith('Bearer ')) return send(401, { error: 'Sign in first.' })

  const url = Deno.env.get('SUPABASE_URL')!
  const asCaller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authz } }, auth: { persistSession: false } })
  const svc = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

  const { data: who, error: whoErr } = await asCaller.auth.getUser(authz.slice(7))
  if (whoErr || !who.user) return send(401, { error: 'Sign in again.' })
  const caller = { id: who.user.id, email: who.user.email }
  const [full, users] = await Promise.all([asCaller.rpc('is_full_access'), asCaller.rpc('can_manage_users')])
  if (full.data !== true) return send(403, { error: 'Only supervisors and payroll can manage logins.' })
  const manager = users.data === true

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return send(400, { error: 'Bad request' }) }
  const action = String(body.action ?? '')
  const personId = String(body.person_id ?? '').trim()
  if (action !== 'list') {
    if (!personId) return send(400, { error: 'Pick a person.' })
    const no = await mayTouch(svc, caller, manager, personId)
    if (no) { audit(caller, `login.${action}.refused`, { target: personId, reason: no }); return send(403, { error: no }) }
  }
  const endSessions = (uid: string) => svc.rpc('end_sessions', { uid })

  switch (action) {
    case 'list': {
      const { data, error } = await svc.from('profiles').select('person_id, email')
      if (error) return oops('list', error)
      return send(200, { logins: data })
    }

    case 'create': {
      const email = String(body.email ?? '').trim().toLowerCase()
      const password = String(body.password ?? '')
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return send(400, { error: 'That email does not look right.' })
      if (weak(password)) return send(400, { error: `The password needs at least ${MIN_PASSWORD} characters.` })
      if (await profileOf(svc, personId)) return send(409, { error: 'This person already has a login.' })
      const made = await svc.auth.admin.createUser({ email, password, email_confirm: true })
      if (made.error || !made.data.user) {
        if (/already|registered|exists/i.test(made.error?.message ?? '')) return send(409, { error: 'That email already has a login.' })
        return oops('create', made.error)
      }
      const uid = made.data.user.id
      const { error } = await svc.from('profiles').upsert({ user_id: uid, person_id: personId, email, must_change_password: true }, { onConflict: 'user_id' })
      if (error) { await svc.auth.admin.deleteUser(uid); return oops('create', error) }
      audit(caller, 'login.create', { target: personId, email })
      return send(200, { ok: true, email })
    }

    case 'reset': {
      const password = String(body.password ?? '')
      if (weak(password)) return send(400, { error: `The password needs at least ${MIN_PASSWORD} characters.` })
      const prof = await profileOf(svc, personId)
      if (!prof) return send(404, { error: 'This person has no login.' })
      const r = await svc.auth.admin.updateUserById(prof.user_id, { password })
      if (r.error) return oops('reset', r.error)
      await endSessions(prof.user_id)          // a new password signs that login out everywhere
      await svc.from('profiles').update({ must_change_password: true }).eq('user_id', prof.user_id)
      audit(caller, 'login.reset', { target: personId })
      return send(200, { ok: true })
    }

    case 'suspend':
    case 'unsuspend': {
      if (!manager) return send(403, { error: 'Only owners and user managers can suspend logins.' })
      const prof = await profileOf(svc, personId)
      if (!prof) return send(404, { error: 'This person has no login.' })
      if (prof.user_id === caller.id) return send(400, { error: 'You cannot suspend yourself.' })
      const on = action === 'suspend'
      const r = await svc.auth.admin.updateUserById(prof.user_id, { ban_duration: on ? BANNED : 'none' })
      if (r.error) return oops('suspend', r.error)
      if (on) await endSessions(prof.user_id)
      await svc.from('profiles').update({
        status: on ? 'suspended' : 'active',
        suspended_reason: on ? String(body.reason ?? '').slice(0, 300) : '',
        suspended_at: on ? new Date().toISOString() : null,
      }).eq('user_id', prof.user_id)
      audit(caller, `login.${action}`, { target: personId })
      return send(200, { ok: true })
    }

    /* lost phone: clear the authenticator so they set a new one up at next sign-in */
    case 'reset-2fa': {
      if (!manager) return send(403, { error: 'Only owners and user managers can reset two-step sign-in.' })
      const prof = await profileOf(svc, personId)
      if (!prof) return send(404, { error: 'This person has no login.' })
      const f = await svc.auth.admin.mfa.listFactors({ userId: prof.user_id })
      if (f.error) return oops('reset-2fa', f.error)
      for (const factor of f.data.factors) {
        const d = await svc.auth.admin.mfa.deleteFactor({ id: factor.id, userId: prof.user_id })
        if (d.error) return oops('reset-2fa', d.error)
      }
      await endSessions(prof.user_id)
      audit(caller, 'login.reset-2fa', { target: personId })
      return send(200, { ok: true })
    }

    case 'remove': {
      const prof = await profileOf(svc, personId)
      if (!prof) return send(404, { error: 'This person has no login.' })
      if (prof.user_id === caller.id) return send(400, { error: 'You cannot remove your own login.' })
      const r = await svc.auth.admin.deleteUser(prof.user_id)
      if (r.error && !/not found/i.test(r.error.message)) return oops('remove', r.error)
      await svc.from('profiles').delete().eq('user_id', prof.user_id)
      audit(caller, 'login.remove', { target: personId })
      return send(200, { ok: true })
    }
  }
  return send(400, { error: 'Unknown action' })
})
