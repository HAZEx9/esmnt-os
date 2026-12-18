// Quasar · designed and built by Haze
/* Quasar on Google Cloud. The app still talks through the supabase-js client, pointed at our
   own API (gcp/api): its queries go to PostgREST there, as they did on Supabase. What Supabase
   did besides, this file does instead, with the same shapes so no page has to change:
     auth     → Identity Platform (Google) email + password, over its REST API
     storage  → Cloud Storage, through short-lived links the API signs
     channel  → polling: a "live" table refetches every few seconds while the tab is open */

const API = (import.meta.env.VITE_API_URL as string)?.replace(/\/$/, '')
const KEY = import.meta.env.VITE_IDP_API_KEY as string
const STORE = 'quasar-auth-gcp'
const IDP = 'https://identitytoolkit.googleapis.com/v1'
const IDP2 = 'https://identitytoolkit.googleapis.com/v2'
const TOKEN = 'https://securetoken.googleapis.com/v1/token'

/* ------------------------------------------------------------------ auth */
interface Saved { idToken: string; refreshToken: string; expiresAt: number; user: { id: string; email: string } }
export interface GcpSession {
  access_token: string; refresh_token: string; expires_at: number; token_type: 'bearer'
  user: { id: string; email: string; aud: 'authenticated'; role: 'authenticated' }
}
type Listener = (event: string, session: GcpSession | null) => void

let saved: Saved | null = (() => {
  try { return JSON.parse(localStorage.getItem(STORE) || 'null') } catch { return null }
})()
const listeners = new Set<Listener>()

/* What the ID token itself says: who, until when, and whether this sign-in used a second step. */
function claims(idToken: string): { sub?: string; email?: string; exp?: number; firebase?: { sign_in_second_factor?: string } } {
  try { return JSON.parse(atob(idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) } catch { return {} }
}
/** true when the current sign-in passed two-step verification (an authenticator code) */
export function signedInWithTwoStep(): boolean {
  return !!saved && !!claims(saved.idToken).firebase?.sign_in_second_factor
}
function fromTokens(idToken: string, refreshToken: string): Saved {
  const c = claims(idToken)
  return { idToken, refreshToken, expiresAt: (c.exp ?? Date.now() / 1000 + 3600) * 1000, user: { id: c.sub ?? '', email: c.email ?? '' } }
}

function asSession(s: Saved | null): GcpSession | null {
  if (!s) return null
  return {
    access_token: s.idToken, refresh_token: s.refreshToken, expires_at: Math.floor(s.expiresAt / 1000), token_type: 'bearer',
    user: { id: s.user.id, email: s.user.email, aud: 'authenticated', role: 'authenticated' },
  }
}
function keep(next: Saved | null, event: string) {
  saved = next
  try { if (next) localStorage.setItem(STORE, JSON.stringify(next)); else localStorage.removeItem(STORE) } catch { /* private mode */ }
  const s = asSession(next)
  listeners.forEach(l => l(event, s))
}
/* another tab signed in or out */
addEventListener('storage', e => {
  if (e.key !== STORE) return
  try { saved = JSON.parse(e.newValue || 'null') } catch { saved = null }
  const s = asSession(saved)
  listeners.forEach(l => l(s ? 'TOKEN_REFRESHED' : 'SIGNED_OUT', s))
})

function message(code: string) {
  if (/INVALID_LOGIN_CREDENTIALS|EMAIL_NOT_FOUND|INVALID_PASSWORD|INVALID_EMAIL/.test(code)) return 'Invalid login credentials'
  if (/USER_DISABLED/.test(code)) return 'This login is suspended.'
  if (/TOO_MANY_ATTEMPTS/.test(code)) return 'Too many tries. Wait a minute and try again.'
  if (/WEAK_PASSWORD|PASSWORD_DOES_NOT_MEET_REQUIREMENTS/.test(code)) return 'The password needs at least 12 characters.'
  if (/INVALID_MFA_PENDING_CREDENTIAL|MFA_PENDING_CREDENTIAL/.test(code)) return 'That took too long. Sign in again.'
  if (/INVALID_CODE|INVALID_VERIFICATION_CODE|INVALID_TOTP/.test(code)) return 'That code is not right. Use the newest code in your authenticator app.'
  if (/CREDENTIAL_TOO_OLD|TOKEN_EXPIRED/.test(code)) return 'Sign out and in again, then try once more.'
  return code || 'Something went wrong. Try again.'
}
async function post(url: string, body: Record<string, unknown>, form = false) {
  const r = await fetch(url, form
    ? { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body as Record<string, string>) }
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(message(j?.error?.message ?? '')), { status: r.status })
  return j
}
function fromSignIn(j: { idToken: string; refreshToken: string; expiresIn: string; localId: string; email: string }): Saved {
  return { idToken: j.idToken, refreshToken: j.refreshToken, expiresAt: Date.now() + Number(j.expiresIn) * 1000, user: { id: j.localId, email: j.email } }
}

let refreshing: Promise<string | null> | null = null
/** A fresh Google ID token for the API, or null when nobody is signed in. */
export async function getToken(): Promise<string | null> {
  if (!saved) return null
  if (saved.expiresAt - Date.now() > 60_000) return saved.idToken
  refreshing ??= (async () => {
    try {
      const j = await post(`${TOKEN}?key=${KEY}`, { grant_type: 'refresh_token', refresh_token: saved!.refreshToken }, true)
      keep({ ...saved!, idToken: j.id_token, refreshToken: j.refresh_token, expiresAt: Date.now() + Number(j.expires_in) * 1000 }, 'TOKEN_REFRESHED')
      return saved!.idToken
    } catch {
      keep(null, 'SIGNED_OUT')       // suspended or removed: the refresh is refused
      return null
    } finally { refreshing = null }
  })()
  return refreshing
}

export const gcpAuth = {
  async getSession() {
    if (saved) await getToken()
    return { data: { session: asSession(saved) }, error: null }
  },
  onAuthStateChange(cb: Listener) {
    listeners.add(cb)
    queueMicrotask(() => cb('INITIAL_SESSION', asSession(saved)))
    return { data: { subscription: { unsubscribe: () => { listeners.delete(cb) } } } }
  },
  /* With two-step on, the password alone returns no session but a pending sign-in, which
     the authenticator code then finishes (verifyCode). */
  async signInWithPassword({ email, password }: { email: string; password: string }) {
    try {
      const j = await post(`${IDP}/accounts:signInWithPassword?key=${KEY}`, { email, password, returnSecureToken: true })
      if (j.mfaPendingCredential) {
        const totp = (j.mfaInfo ?? []).find((m: { totpInfo?: object }) => m.totpInfo) ?? (j.mfaInfo ?? [])[0]
        return { data: { session: null, user: null, twoStep: { pending: j.mfaPendingCredential as string, enrollmentId: totp?.mfaEnrollmentId as string } }, error: null }
      }
      keep(fromSignIn(j), 'SIGNED_IN')
      return { data: { session: asSession(saved), user: asSession(saved)!.user, twoStep: null }, error: null }
    } catch (e) {
      return { data: { session: null, user: null, twoStep: null }, error: e as Error }
    }
  },
  /** finish a two-step sign-in with the six-digit code from the authenticator app */
  async verifyCode(pending: string, enrollmentId: string, code: string) {
    try {
      const j = await post(`${IDP2}/accounts/mfaSignIn:finalize?key=${KEY}`, {
        mfaPendingCredential: pending, mfaEnrollmentId: enrollmentId, totpVerificationInfo: { verificationCode: code },
      })
      keep(fromTokens(j.idToken, j.refreshToken), 'SIGNED_IN')
      return { error: null }
    } catch (e) { return { error: e as Error } }
  },
  /** step 1 of turning two-step on: a secret for the authenticator app */
  async startTwoStep() {
    const idToken = await getToken()
    if (!idToken) throw new Error('Sign in first.')
    const j = await post(`${IDP2}/accounts/mfaEnrollment:start?key=${KEY}`, { idToken, totpEnrollmentInfo: {} })
    const t = j.totpSessionInfo
    return { secret: t.sharedSecretKey as string, session: t.sessionInfo as string, digits: Number(t.verificationCodeLength || 6), period: Number(t.periodSec || 30), algorithm: String(t.hashingAlgorithm || 'SHA1') }
  },
  /** step 2: the first code from the app proves it is set up. Returns true when this sign-in
      now counts as two-step; false when the person must sign in again with a code. */
  async finishTwoStep(session: string, code: string, device: string) {
    const idToken = await getToken()
    if (!idToken) throw new Error('Sign in first.')
    const j = await post(`${IDP2}/accounts/mfaEnrollment:finalize?key=${KEY}`, {
      idToken, displayName: device.slice(0, 60) || 'Authenticator app', totpVerificationInfo: { sessionInfo: session, verificationCode: code },
    })
    if (j.idToken) keep(fromTokens(j.idToken, j.refreshToken ?? saved!.refreshToken), 'USER_UPDATED')
    return signedInWithTwoStep()
  },
  async updateUser({ password }: { password?: string }) {
    try {
      const idToken = await getToken()
      if (!idToken) throw new Error('Sign in first.')
      if (password) {
        const j = await post(`${IDP}/accounts:update?key=${KEY}`, { idToken, password, returnSecureToken: true })
        keep({ ...saved!, idToken: j.idToken, refreshToken: j.refreshToken, expiresAt: Date.now() + Number(j.expiresIn) * 1000 }, 'USER_UPDATED')
      }
      return { data: { user: asSession(saved)?.user ?? null }, error: null }
    } catch (e) {
      return { data: { user: null }, error: e as Error }
    }
  },
  async signOut() {
    keep(null, 'SIGNED_OUT')
    return { error: null }
  },
}

/* ------------------------------------------------------------------ storage */
async function api(path: string, body: unknown) {
  const token = await getToken()
  const r = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j?.error || `Request failed (${r.status})`)
  return j
}
const fail = (e: unknown) => ({ data: null, error: Object.assign(e instanceof Error ? e : new Error(String(e)), { statusCode: '400' }) })

export const gcpStorage = {
  from(bucket: string) {
    /* Announcement files have their own rules on the API (who may post, which types, how big),
       and the API picks the path: <person>/<random id>/<name>. Only the name given here counts. */
    if (bucket === 'announcements') return {
      async upload(path: string, file: Blob, opts?: { contentType?: string; upsert?: boolean }) {
        try {
          const type = opts?.contentType || file.type || 'application/octet-stream'
          const name = path.split('/').pop()
          const j = await api('/files/announcements/upload-url', { name, contentType: type, size: file.size })
          const r = await fetch(j.url, { method: 'PUT', headers: j.headers, body: file })
          if (!r.ok) throw new Error(`The upload failed (${r.status}).`)
          return { data: { path: j.path as string, fullPath: `${bucket}/${j.path}`, id: j.path as string }, error: null }
        } catch (e) { return fail(e) }
      },
      async remove(paths: string[]) {
        try {
          await api('/files/announcements/remove', { paths })
          return { data: paths.map(name => ({ name })), error: null }
        } catch (e) { return fail(e) }
      },
      async createSignedUrl(path: string, expiresIn: number) {
        try {
          const { signedUrl } = await api('/files/announcements/read-url', { path, expiresIn })
          return { data: { signedUrl }, error: null }
        } catch (e) { return fail(e) }
      },
      async createSignedUrls(paths: string[], expiresIn: number) {
        try {
          const { urls } = await api('/files/announcements/read-url', { paths, expiresIn })
          return { data: paths.map(path => ({ path, signedUrl: urls[path] ?? '', error: urls[path] ? null : 'missing' })), error: null }
        } catch (e) { return fail(e) }
      },
    }
    return {
      async upload(path: string, file: Blob, opts?: { contentType?: string; upsert?: boolean }) {
        try {
          const type = opts?.contentType || file.type || 'application/octet-stream'
          const { url, headers } = await api('/files/upload-url', { bucket, path, contentType: type, size: file.size })
          const r = await fetch(url, { method: 'PUT', headers, body: file })
          if (r.status === 412) throw new Error('A file with that name is already there.')
          if (!r.ok) throw new Error(`The upload failed (${r.status}).`)
          return { data: { path, fullPath: `${bucket}/${path}`, id: path }, error: null }
        } catch (e) { return fail(e) }
      },
      async remove(paths: string[]) {
        try {
          await api('/files/remove', { bucket, paths })
          return { data: paths.map(name => ({ name })), error: null }
        } catch (e) { return fail(e) }
      },
      async createSignedUrl(path: string, expiresIn: number) {
        try {
          const { signedUrl } = await api('/files/read-url', { bucket, path, expiresIn })
          return { data: { signedUrl }, error: null }
        } catch (e) { return fail(e) }
      },
    }
  },
}

/* ------------------------------------------------------------------ live tables */
/* One stream per tab from the API's /live: the database names each table as it changes
   (only the name, never the rows), and every channel watching that table refetches through
   the normal, permission-checked queries. The stream reconnects by itself; while it is down
   the channels fall back to refetching every few seconds, and on every (re)connect they
   refetch once, so nothing sent in a gap is missed. */
const FALLBACK = 10_000
type Cb = () => void
const watchers = new Map<string, Set<Cb>>()      // table → callbacks
let streamOn = false, streamWanted = false, abort: AbortController | null = null, retry = 1000
let fallback: ReturnType<typeof setInterval> | undefined

function fire(tables?: Iterable<string>) {
  const run = new Set<Cb>()
  for (const t of tables ?? watchers.keys()) watchers.get(t)?.forEach(cb => run.add(cb))
  run.forEach(cb => { try { cb() } catch { /* one bad listener must not stop the rest */ } })
}
function setFallback(on: boolean) {
  if (on && !fallback) fallback = setInterval(() => { if (!document.hidden && saved) fire() }, FALLBACK)
  if (!on && fallback) { clearInterval(fallback); fallback = undefined }
}
async function runStream() {
  if (streamOn) return
  streamOn = true
  while (streamWanted) {
    const token = saved ? await getToken() : null
    if (!token) { setFallback(false); await new Promise(r => setTimeout(r, 5000)); continue }
    abort = new AbortController()
    let opened = false
    try {
      const r = await fetch(`${API}/live`, { headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' }, signal: abort.signal, cache: 'no-store' })
      if (!r.ok || !r.body) throw new Error(`live ${r.status}`)
      opened = true; retry = 1000
      setFallback(false)
      fire()                                     // catch up on anything missed while away
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader()
      let buf = ''
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        buf += value
        let at
        while ((at = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, at); buf = buf.slice(at + 2)
          const data = block.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('')
          if (data === '*') fire()
          else if (data) fire(data.split(',').filter(Boolean))
        }
      }
    } catch { /* dropped, refused or stopped: try again below */ }
    abort = null
    if (!streamWanted) break
    setFallback(true)
    await new Promise(r => setTimeout(r, opened ? 500 : retry))
    if (!opened) retry = Math.min(retry * 2, 30_000)
  }
  setFallback(false)
  streamOn = false
}
function want() {
  const on = watchers.size > 0
  if (on === streamWanted) return
  streamWanted = on
  if (on) void runStream()
  else abort?.abort()
}
/* signing out ends the stream; signing in starts it again */
listeners.add((event) => { if (event === 'SIGNED_OUT' || event === 'SIGNED_IN') abort?.abort() })
/* the network came back: reconnect now instead of waiting out the backoff */
addEventListener('online', () => abort?.abort())

export function gcpChannel(_name: string) {
  const mine: [string, Cb][] = []
  const ch = {
    on(_type: string, filter: { table?: string } | undefined, cb: Cb) { mine.push([filter?.table ?? '*', cb]); return ch },
    subscribe() {
      for (const [t, cb] of mine) { if (!watchers.has(t)) watchers.set(t, new Set()); watchers.get(t)!.add(cb) }
      want()
      return ch
    },
    _stop() {
      for (const [t, cb] of mine) { const w = watchers.get(t); w?.delete(cb); if (w && !w.size) watchers.delete(t) }
      want()
    },
  }
  return ch
}
export function gcpRemoveChannel(ch: { _stop?: () => void }) {
  ch?._stop?.()
  return Promise.resolve('ok' as const)
}
