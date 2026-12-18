// Quasar · the API on Cloud Run. Stands where Supabase stood:
//   /rest/v1/*                     → PostgREST (a sidecar on 127.0.0.1:3000), as the signed-in person
//   /functions/v1/staff-admin      → create, reset, suspend and remove logins (Identity Platform)
//   /files/upload-url | read-url | remove  → Cloud Storage links for the app's file buckets
//   /live                          → which tables just changed, as a stream (live.mjs)
//   /intake/v1/careers | contact   → the Legacy website's forms, no sign-in (intake.mjs)
//   /files/announcements/upload-url | read-url | remove → files on announcements (announce-files.mjs)
// Logins are Identity Platform accounts. Each request's Google ID token is checked here and
// swapped for a short token PostgREST trusts, carrying { sub: uid, role: 'authenticated' },
// so the database's row-level security rules see the same auth.uid() they did on Supabase.
import http from 'node:http'
import { randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { Storage } from '@google-cloud/storage'
import jwt from 'jsonwebtoken'
import pg from 'pg'
import { intake, intakeCors } from './intake.mjs'
import { announcementFiles } from './announce-files.mjs'
import { liveHub } from './live.mjs'

const env = process.env
const PORT = Number(env.PORT || 8080)
const PGRST = env.PGRST_URL || 'http://127.0.0.1:3000'
const SECRET = env.PGRST_JWT_SECRET
const PROJECT = env.GOOGLE_CLOUD_PROJECT || 'software-flair'
/* every login must use two-step sign-in; MFA_REQUIRED=false is the emergency off switch */
const TWO_STEP = env.MFA_REQUIRED !== 'false'
if (!SECRET) throw new Error('PGRST_JWT_SECRET is not set')

initializeApp({ projectId: PROJECT })
const auth = getAuth()
const bucket = new Storage().bucket(env.FILES_BUCKET || 'software-flair-quasar-files-us')
const DB = { host: env.DB_HOST || '/cloudsql/software-flair:us-central1:quasar-db-us', user: env.DB_USER || 'postgres', password: env.DB_PASSWORD, database: 'quasar' }
const db = new pg.Pool({ ...DB, max: 3 })
const live = liveHub(DB)

/* The app's buckets, with Supabase's limits. Every one is HR-only (is_full_access). */
const BUCKETS = {
  'recordings':      { max: 200 * 1024 * 1024, types: [/^audio\//, /^video\//] },
  'applicant-files': { max: 20 * 1024 * 1024,  types: [/^image\//, /^application\/pdf$/] },
  'hr-files':        { max: 20 * 1024 * 1024,  types: [/^image\//, /^application\/pdf$/] },
}

/* Only Quasar's own pages may call the API from a browser. Sign-ins travel as bearer tokens,
   not cookies, so this is defence in depth: another site cannot read the answers. */
const APP_ORIGINS = (env.APP_ORIGINS || 'https://quasars.app,https://quasar-924179754878.us-central1.run.app')
  .split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean)
/* Every API answer: never cached, never sniffed, never framed, HTTPS only. */
const SECURE = {
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'Cross-Origin-Resource-Policy': 'same-site',
}
function corsFor(req) {
  const o = String(req.headers.origin || '').replace(/\/$/, '')
  return {
    ...SECURE,
    ...(APP_ORIGINS.includes(o) ? { 'Access-Control-Allow-Origin': o } : {}),
    Vary: 'Origin',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, prefer, range, range-unit, accept-profile, content-profile, x-upsert, x-supabase-api-version',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS, HEAD',
    'Access-Control-Expose-Headers': 'content-range, content-location, preference-applied, location',
    'Access-Control-Max-Age': '3600',
  }
}

/* One line per sensitive action, as structured JSON: Cloud Logging keeps it and it can be
   searched by actor, action and target (jsonPayload.audit = true). */
function audit(user, action, detail = {}) {
  console.log(JSON.stringify({ severity: 'NOTICE', audit: true, actor: user?.id ?? null, actorEmail: user?.email ?? null, action, ...detail }))
}
/* A server error is logged in full but never shown to the caller. */
function oops(res, where, e, status = 500) {
  console.error(JSON.stringify({ severity: 'ERROR', where, message: String(e?.message || e), code: e?.code }))
  return send(res, status, { error: 'Something went wrong on the server.' })
}

function send(res, status, body) {
  res.writeHead(status, { ...res.cors, 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}
async function readJson(req) {
  let s = ''
  for await (const c of req) { s += c; if (s.length > 1e6) throw new Error('too big') }
  return s ? JSON.parse(s) : {}
}

/* ---------------------------------------------------------------- who is calling */
const seen = new Map()   // id token → { user, until }: checking revocation costs a round trip
async function caller(req) {
  const h = req.headers.authorization || ''
  const token = h.replace(/^Bearer\s+/i, '')
  if (!token || token.split('.').length !== 3) return null
  const hit = seen.get(token)
  if (hit && hit.until > Date.now()) return hit.user
  try {
    const d = await auth.verifyIdToken(token, true)     // true: refuses disabled (suspended) logins
    const user = { id: d.uid, email: d.email ?? null, exp: d.exp, twoStep: !!d.firebase?.sign_in_second_factor }
    if (seen.size > 5000) seen.clear()
    seen.set(token, { user, until: Math.min(Date.now() + 60_000, d.exp * 1000) })
    return user
  } catch {
    return 'invalid'
  }
}
function dbToken(user) {
  return jwt.sign({ sub: user.id, email: user.email, role: 'authenticated', aud: 'authenticated' }, SECRET, { expiresIn: 300 })
}
/* Ask the database, as the caller, a function such as my_person. */
async function rpc(user, name) {
  const r = await fetch(`${PGRST}/rpc/${name}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${dbToken(user)}`, 'Content-Type': 'application/json' },
    body: '{}',
  })
  return r.ok ? await r.json() : null
}
/* ...or a yes/no rule such as is_full_access. */
async function rule(user, name) {
  return (await rpc(user, name)) === true
}

/* ---------------------------------------------------------------- PostgREST */
const PASS_REQ = ['accept', 'content-type', 'prefer', 'range', 'range-unit', 'accept-profile', 'content-profile']
const PASS_RES = ['content-type', 'content-range', 'content-location', 'preference-applied', 'location']
async function rest(req, res, user, path) {
  const headers = {}
  for (const k of PASS_REQ) if (req.headers[k]) headers[k] = req.headers[k]
  if (user) headers.authorization = `Bearer ${dbToken(user)}`
  const hasBody = !['GET', 'HEAD'].includes(req.method)
  const r = await fetch(PGRST + path, {
    method: req.method, headers,
    body: hasBody ? Readable.toWeb(req) : undefined,
    duplex: hasBody ? 'half' : undefined,
  })
  const out = { ...res.cors }
  for (const k of PASS_RES) { const v = r.headers.get(k); if (v) out[k] = v }
  res.writeHead(r.status, out)
  if (r.body) Readable.fromWeb(r.body).pipe(res); else res.end()
}

/* ---------------------------------------------------------------- staff-admin */
async function profileOf(pid) {
  return (await db.query('select user_id, email from public.profiles where person_id = $1', [pid])).rows[0]
}
/* Whose login the caller may change. HR (full access) manages ordinary logins, but an owner's
   login only an owner may touch, and a user manager's only a user manager: otherwise a team
   lead could reset an owner's password and sign in as them. */
async function mayTouch(user, personId) {
  const { rows: [t] } = await db.query(
    `select pe.owner,
            array(select unnest(coalesce(r.powers, '{}') || coalesce(pr.extra_powers, '{}'))
                  except select unnest(coalesce(pr.removed_powers, '{}'))) as powers
       from public.people pe
       left join public.profiles pr on pr.person_id = pe.id
       left join public.roles r on r.id = pr.role_id
      where pe.id = $1`, [personId])
  if (!t) return 'There is no such person.'
  if (t.owner) {
    const { rows: [me] } = await db.query(
      'select pe.owner from public.profiles pr join public.people pe on pe.id = pr.person_id where pr.user_id = $1', [user.id])
    if (!me?.owner) return "Only an owner can change an owner's login."
  }
  if ((t.powers || []).includes('users') && !(await rule(user, 'can_manage_users'))) return "Only user managers can change a user manager's login."
  return null
}
/* Same floor as Identity Platform's password policy (gcp/README.md): long beats complex. */
const MIN_PASSWORD = 12
const weak = pw => pw.length < MIN_PASSWORD || pw.length > 128

async function staffAdmin(req, res, user) {
  if (!(await rule(user, 'is_full_access'))) return send(res, 403, { error: 'Only supervisors and payroll can manage logins.' })
  let body
  try { body = await readJson(req) } catch { return send(res, 400, { error: 'Bad request' }) }
  const personId = String(body.person_id ?? '').trim()
  if (body.action !== 'list') {
    if (!personId) return send(res, 400, { error: 'Pick a person.' })
    const no = await mayTouch(user, personId)
    if (no) { audit(user, `login.${body.action}.refused`, { target: personId, reason: no }); return send(res, 403, { error: no }) }
  }

  switch (body.action) {
    case 'list': {
      const { rows } = await db.query('select person_id, email from public.profiles')
      return send(res, 200, { logins: rows })
    }

    case 'create': {
      const email = String(body.email ?? '').trim().toLowerCase()
      const password = String(body.password ?? '')
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return send(res, 400, { error: 'That email does not look right.' })
      if (weak(password)) return send(res, 400, { error: `The password needs at least ${MIN_PASSWORD} characters.` })
      if (await profileOf(personId)) return send(res, 409, { error: 'This person already has a login.' })
      const uid = randomUUID()
      try {
        await auth.createUser({ uid, email, password, emailVerified: true })
      } catch (e) {
        const taken = e.code === 'auth/email-already-exists'
        if (taken) return send(res, 409, { error: 'That email already has a login.' })
        return oops(res, 'staff-admin.create', e)
      }
      try {
        await db.query('insert into auth.users (id, email) values ($1, $2)', [uid, email])
        await db.query('insert into public.profiles (user_id, person_id, email, must_change_password) values ($1, $2, $3, true) on conflict (user_id) do update set must_change_password = true', [uid, personId, email])
      } catch (e) {
        await auth.deleteUser(uid).catch(() => {})
        await db.query('delete from auth.users where id = $1', [uid]).catch(() => {})
        return oops(res, 'staff-admin.create', e)
      }
      audit(user, 'login.create', { target: personId, email })
      return send(res, 200, { ok: true, email })
    }

    case 'reset': {
      const password = String(body.password ?? '')
      if (weak(password)) return send(res, 400, { error: `The password needs at least ${MIN_PASSWORD} characters.` })
      const prof = await profileOf(personId)
      if (!prof) return send(res, 404, { error: 'This person has no login.' })
      /* a new password also signs that login out everywhere else */
      try {
        await auth.updateUser(prof.user_id, { password })
        await auth.revokeRefreshTokens(prof.user_id)
      } catch (e) { return oops(res, 'staff-admin.reset', e) }
      seen.clear()
      await db.query('update public.profiles set must_change_password = true where user_id = $1', [prof.user_id])
      audit(user, 'login.reset', { target: personId })
      return send(res, 200, { ok: true })
    }

    /* Suspending disables the login (no sign-ins, tokens refused) and marks the profile,
       which the database rules read. Only owners and holders of 'users'; never yourself. */
    case 'suspend':
    case 'unsuspend': {
      if (!(await rule(user, 'can_manage_users'))) return send(res, 403, { error: 'Only owners and user managers can suspend logins.' })
      const prof = await profileOf(personId)
      if (!prof) return send(res, 404, { error: 'This person has no login.' })
      if (prof.user_id === user.id) return send(res, 400, { error: 'You cannot suspend yourself.' })
      const on = body.action === 'suspend'
      try {
        await auth.updateUser(prof.user_id, { disabled: on })
        if (on) await auth.revokeRefreshTokens(prof.user_id)
      } catch (e) { return oops(res, 'staff-admin.suspend', e) }
      seen.clear()
      audit(user, `login.${body.action}`, { target: personId })
      await db.query(
        'update public.profiles set status = $2, suspended_reason = $3, suspended_at = $4 where user_id = $1',
        [prof.user_id, on ? 'suspended' : 'active', on ? String(body.reason ?? '').slice(0, 300) : '', on ? new Date() : null])
      return send(res, 200, { ok: true })
    }

    /* Lost phone: clear the login's authenticator so they set a new one up at next sign-in.
       Owners and user managers only (and an owner's only by an owner, see mayTouch). */
    case 'reset-2fa': {
      if (!(await rule(user, 'can_manage_users'))) return send(res, 403, { error: 'Only owners and user managers can reset two-step sign-in.' })
      const prof = await profileOf(personId)
      if (!prof) return send(res, 404, { error: 'This person has no login.' })
      try {
        await auth.updateUser(prof.user_id, { multiFactor: { enrolledFactors: null } })
        await auth.revokeRefreshTokens(prof.user_id)
      } catch (e) { return oops(res, 'staff-admin.reset-2fa', e) }
      seen.clear()
      audit(user, 'login.reset-2fa', { target: personId })
      return send(res, 200, { ok: true })
    }

    case 'remove': {
      const prof = await profileOf(personId)
      if (!prof) return send(res, 404, { error: 'This person has no login.' })
      if (prof.user_id === user.id) return send(res, 400, { error: 'You cannot remove your own login.' })
      try { await auth.deleteUser(prof.user_id) } catch (e) { if (e.code !== 'auth/user-not-found') return oops(res, 'staff-admin.remove', e) }
      seen.clear()
      audit(user, 'login.remove', { target: personId })
      await db.query('delete from auth.users where id = $1', [prof.user_id])
      return send(res, 200, { ok: true })
    }
  }
  return send(res, 400, { error: 'Unknown action' })
}

/* ---------------------------------------------------------------- files */
function cleanPath(p) {
  const s = String(p ?? '')
  if (!s || s.length > 500 || s.startsWith('/') || s.split('/').some(x => x === '..' || x === '')) return null
  return s
}
async function files(req, res, user, what) {
  if (!(await rule(user, 'is_full_access'))) return send(res, 403, { error: 'Only HR can open these files.' })
  let body
  try { body = await readJson(req) } catch { return send(res, 400, { error: 'Bad request' }) }
  const b = BUCKETS[body.bucket]
  if (!b) return send(res, 400, { error: 'Unknown bucket' })

  if (what === 'remove') {
    const paths = (Array.isArray(body.paths) ? body.paths : []).map(cleanPath).filter(Boolean)
    await Promise.all(paths.map(p => bucket.file(`${body.bucket}/${p}`).delete({ ignoreNotFound: true })))
    audit(user, 'file.remove', { bucket: body.bucket, paths })
    return send(res, 200, { removed: paths })
  }

  const path = cleanPath(body.path)
  if (!path) return send(res, 400, { error: 'Bad file path' })
  const file = bucket.file(`${body.bucket}/${path}`)

  if (what === 'read-url') {
    /* a link to a CV or a recording works for an hour at most, so a copied link soon dies */
    const secs = Math.min(Math.max(Number(body.expiresIn) || 60, 10), 3600)
    audit(user, 'file.read', { bucket: body.bucket, path })
    const [url] = await file.getSignedUrl({ version: 'v4', action: 'read', expires: Date.now() + secs * 1000 })
    return send(res, 200, { signedUrl: url })
  }

  if (what === 'upload-url') {
    const type = String(body.contentType ?? '')
    const size = Number(body.size)
    if (!b.types.some(t => t.test(type))) return send(res, 400, { error: 'That kind of file is not allowed here.' })
    if (!(size > 0) || size > b.max) return send(res, 400, { error: `That file is larger than ${Math.round(b.max / 1048576)} MB.` })
    const headers = { 'x-goog-if-generation-match': '0', 'x-goog-content-length-range': `0,${b.max}` }
    const [url] = await file.getSignedUrl({
      version: 'v4', action: 'write', expires: Date.now() + 15 * 60_000,
      contentType: type, extensionHeaders: headers,
    })
    audit(user, 'file.upload', { bucket: body.bucket, path, type, size })
    return send(res, 200, { url, headers: { 'Content-Type': type, ...headers }, path })
  }
  return send(res, 404, { error: 'Not found' })
}

/* ---------------------------------------------------------------- routing */
http.createServer(async (req, res) => {
  res.cors = corsFor(req)
  try {
    const url = new URL(req.url, 'http://x')
    const form = url.pathname.match(/^\/intake\/v1\/([a-z]+)$/)
    if (form && req.method === 'OPTIONS') {
      res.writeHead(204, { ...intakeCors(req), 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Max-Age': '3600' })
      return res.end()
    }
    if (req.method === 'OPTIONS') { res.writeHead(204, res.cors); return res.end() }
    if (url.pathname === '/' || url.pathname === '/healthz') return send(res, 200, { ok: true })
    /* the website's forms: public, so before any sign-in check, with their own spam rules */
    if (form && req.method === 'POST') return await intake(req, res, form[1], { db, bucket })

    const user = await caller(req)
    if (user === 'invalid') return send(res, 401, { code: 'PGRST301', message: 'Your sign-in has expired. Sign in again.', error: 'Your sign-in has expired. Sign in again.' })

    /* nothing in the database is for people who are not signed in */
    if (!user) return send(res, 401, { code: 'PGRST301', message: 'Sign in first.', error: 'Sign in first.' })
    /* Two-step sign-in is required for every login. Until it is on, a login may only read its
       own profile and confirm a password change: enough for the app to walk them through setup. */
    if (TWO_STEP && !user.twoStep) {
      const setup = (req.method === 'GET' && url.pathname === '/rest/v1/profiles' && url.searchParams.get('user_id') === `eq.${user.id}`)
        || (req.method === 'POST' && url.pathname === '/rest/v1/rpc/password_changed')
      if (!setup) return send(res, 403, { code: 'MFA_REQUIRED', message: 'Turn on two-step sign-in first.', error: 'Turn on two-step sign-in first.' })
    }
    if (url.pathname.startsWith('/rest/v1/')) return await rest(req, res, user, url.pathname.slice(8) + url.search)
    if (url.pathname === '/live' && req.method === 'GET') return live.open(req, res, res.cors)
    if (url.pathname === '/functions/v1/staff-admin' && req.method === 'POST') return await staffAdmin(req, res, user)
    const ann = url.pathname.match(/^\/files\/announcements\/(upload-url|read-url|remove)$/)
    if (ann && req.method === 'POST') return await announcementFiles(req, res, user, ann[1], { bucket, rule, rpc, send, readJson })
    const m = url.pathname.match(/^\/files\/(upload-url|read-url|remove)$/)
    if (m && req.method === 'POST') return await files(req, res, user, m[1])
    return send(res, 404, { error: 'Not found' })
  } catch (e) {
    if (!res.headersSent) oops(res, 'request', e)
    else { console.error(e); res.end() }
  }
}).listen(PORT, () => console.log(`quasar-api on ${PORT}`))
