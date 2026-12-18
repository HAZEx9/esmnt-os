// ESMNT OS · built on Quasar by Haze
/* product-admin: ESMNT OS reaching into a product's own back end.

   The browser calls this with the staff member's ESMNT OS session. This function checks who they
   are against ESMNT OS's own rules (the same database functions the row-level security uses),
   then talks to the product with that product's admin key, which lives only in this function's
   secrets. Every call that changes something is written to ESMNT OS's product audit log.

   Who may do what:
     health, usage                 anyone who can see the product (See products, or on its team)
     everything else               Run products (product_admin)

   Secrets, per product (set with `supabase secrets set`, never committed):
     MOKHTAR_SUPABASE_URL          https://<ref>.supabase.co of the Mokhtar project
     MOKHTAR_SERVICE_ROLE_KEY      Mokhtar's service role key
     MOKHTAR_RESET_REDIRECT        optional: where Mokhtar's reset email sends people back to
   SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are ESMNT OS's own and are
   provided by Supabase to every function. */
import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { mokhtar } from './mokhtar.ts'
import type { Adapter, Action, Reply } from './types.ts'

const ADAPTERS: Record<string, Adapter> = { mokhtar }
const READ_ONLY: Action[] = ['health', 'usage']
const ACTIONS: Action[] = ['health', 'usage', 'sync_users', 'suspend_user', 'restore_user', 'reset_password', 'pause_org', 'resume_org']

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ ok: false, message: 'POST only.' }, 405)

  const auth = req.headers.get('Authorization') ?? ''
  if (!auth.startsWith('Bearer ')) return json({ ok: false, message: 'Sign in first.' }, 401)
  let body: Record<string, unknown>
  try { body = await req.json() } catch { return json({ ok: false, message: 'Send JSON.' }, 400) }
  const product = String(body.product ?? ''), action = String(body.action ?? '') as Action
  if (!ACTIONS.includes(action)) return json({ ok: false, message: `Unknown action ${action}.` }, 400)

  /* who is asking, by ESMNT OS's own rules */
  const url = Deno.env.get('SUPABASE_URL')!
  const asCaller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } })
  const [see, admin, person] = await Promise.all([
    asCaller.rpc('can_see_product', { pid: product }),
    asCaller.rpc('me_product_admin'),
    asCaller.rpc('my_person'),
  ])
  if (see.error || admin.error) return json({ ok: false, message: 'Could not check your access. Sign in again.' }, 401)
  if (!see.data) return json({ ok: false, message: 'You cannot see this product.' }, 403)
  if (!READ_ONLY.includes(action) && !admin.data) return json({ ok: false, message: 'Only Run products can do this.' }, 403)

  const adapter = ADAPTERS[product]
  if (!adapter) return json({ ok: false, message: 'This product has no connector yet.' })
  const svc: SupabaseClient = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

  let reply: Reply
  try {
    reply = await adapter(action, body, { esmnt: svc, product })
  } catch (e) {
    reply = { ok: false, message: e instanceof Error ? e.message : String(e) }
  }

  /* the audit log: every change, and every failed attempt at one */
  if (!READ_ONLY.includes(action)) {
    const target = String(body.user ?? body.org ?? product)
    await svc.from('product_audit').insert({
      actor_id: (person.data as string | null) ?? null, product_id: product, action: `connector.${action}`, target,
      detail: { ok: reply.ok, message: reply.message ?? '', ...(reply.audit ?? {}) },
    })
  }
  const { audit: _hidden, ...out } = reply
  return json(out)
})
