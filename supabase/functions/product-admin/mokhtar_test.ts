// ESMNT OS · built on Quasar by Haze
/* The Mokhtar adapter against a stand-in for both Supabase projects (no network, no keys).
   Run: deno test --allow-env supabase/functions/product-admin/mokhtar_test.ts */
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { mokhtar } from './mokhtar.ts'

const eq = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`) }
Deno.env.set('MOKHTAR_SUPABASE_URL', 'https://mokhtar.test')
Deno.env.set('MOKHTAR_SERVICE_ROLE_KEY', 'test-key')

const U1 = '11111111-1111-4111-8111-111111111111', U2 = '22222222-2222-4222-8222-222222222222'
const users = [
  { id: U1, email: 'Owner@Acme.example', user_metadata: { full_name: 'Ola Owner' }, last_sign_in_at: '2026-12-01T00:00:00Z' },
  { id: U2, email: 'viewer@acme.example', user_metadata: {}, invited_at: '2026-12-02T00:00:00Z', banned_until: '2126-01-01T00:00:00Z' },
]
const calls: { method: string; url: string; body: unknown }[] = []
const esmntCustomers: Record<string, unknown>[] = []
globalThis.fetch = (async (input: Request | URL | string, init?: RequestInit) => {
  const req = input instanceof Request ? input : new Request(String(input), init)
  const url = new URL(req.url), body = req.method === 'GET' || req.method === 'HEAD' ? null : await req.clone().text().then(t => (t ? JSON.parse(t) : null))
  calls.push({ method: req.method, url: url.pathname + url.search, body })
  const ok = (v: unknown, h: Record<string, string> = {}) => new Response(JSON.stringify(v), { status: 200, headers: { 'Content-Type': 'application/json', ...h } })
  if (url.host === 'mokhtar.test') {
    if (url.pathname === '/auth/v1/admin/users') return ok({ users, aud: 'authenticated' })
    if (url.pathname.startsWith('/auth/v1/admin/users/')) return ok({ id: url.pathname.split('/').pop(), email: 'x@acme.example' })
    if (url.pathname === '/rest/v1/memberships') return ok([{ user_id: U1, organization_id: 'o1', role: 'owner' }, { user_id: U2, organization_id: 'o1', role: 'viewer' }])
    if (url.pathname === '/rest/v1/organizations') return ok([{ id: 'o1', name: 'Acme Co' }], { 'Content-Range': '0-0/1' })
  }
  if (url.host === 'esmnt.test') {
    if (url.pathname === '/rest/v1/customers' && req.method === 'GET') return ok(esmntCustomers)
    if (url.pathname === '/rest/v1/customers' && req.method === 'POST') { esmntCustomers.push({ id: 'c1', name: 'Acme Co' }); return ok({ id: 'c1' }) }
    if (url.pathname === '/rest/v1/product_users' && req.method === 'POST') return new Response(null, { status: 201 })
    if (url.pathname === '/rest/v1/product_users' && req.method === 'GET') return ok([{ email: 'owner@acme.example' }, { email: 'left@acme.example' }])
    if (url.pathname === '/rest/v1/product_users' && req.method === 'PATCH') return new Response(null, { status: 204 })
  }
  return new Response(JSON.stringify({ message: `unexpected ${req.method} ${url}` }), { status: 404 })
}) as typeof fetch

const esmnt = createClient('https://esmnt.test', 'esmnt-key', { auth: { persistSession: false } })

Deno.test('sync copies Mokhtar users into ESMNT OS with their role, status and company', async () => {
  calls.length = 0
  const r = await mokhtar('sync_users', {}, { esmnt, product: 'mokhtar' })
  eq(r.ok, true)
  eq(r.message, '2 Mokhtar users synced, 1 new customers. 1 here are no longer in Mokhtar.')
  const up = calls.find(c => c.url.startsWith('/rest/v1/product_users') && c.method === 'POST')!
  eq(up.url.includes('on_conflict=product_id%2Cemail') || up.url.includes('on_conflict=product_id,email'), true)
  eq(up.body, [
    { product_id: 'mokhtar', external_id: U1, email: 'owner@acme.example', name: 'Ola Owner', role: 'owner', status: 'active', last_seen_at: '2026-12-01T00:00:00Z', customer_id: 'c1' },
    { product_id: 'mokhtar', external_id: U2, email: 'viewer@acme.example', name: '', role: 'viewer', status: 'suspended', last_seen_at: null, customer_id: 'c1' },
  ])
})

Deno.test('suspend bans the user for good in Mokhtar and marks them here', async () => {
  calls.length = 0
  const r = await mokhtar('suspend_user', { user: U1 }, { esmnt, product: 'mokhtar' })
  eq(r.ok, true)
  const put = calls.find(c => c.method === 'PUT')!
  eq(put.url, `/auth/v1/admin/users/${U1}`)
  eq(put.body, { ban_duration: '876000h' })
  eq(calls.some(c => c.method === 'PATCH' && c.url.includes('product_users') && JSON.stringify(c.body) === '{"status":"suspended"}'), true)
})

Deno.test('restore lifts the ban', async () => {
  calls.length = 0
  await mokhtar('restore_user', { user: U1 }, { esmnt, product: 'mokhtar' })
  eq(calls.find(c => c.method === 'PUT')!.body, { ban_duration: 'none' })
})

Deno.test('a missing key says what to set', async () => {
  Deno.env.delete('MOKHTAR_SERVICE_ROLE_KEY')
  try { await mokhtar('health', {}, { esmnt, product: 'mokhtar' }); throw new Error('should have thrown') }
  catch (e) { eq(String((e as Error).message).includes('MOKHTAR_SERVICE_ROLE_KEY'), true) }
  Deno.env.set('MOKHTAR_SERVICE_ROLE_KEY', 'test-key')
})
