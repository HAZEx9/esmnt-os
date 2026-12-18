// Quasar · designed and built by Haze
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { gcpAuth, gcpChannel, gcpRemoveChannel, gcpStorage, getToken } from './gcp'

const url = import.meta.env.VITE_API_URL as string
const supaUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supaKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** which backend this build talks to: Supabase when its URL is set (ESMNT OS), else Google Cloud */
export const BACKEND: 'supabase' | 'gcp' = supaUrl ? 'supabase' : 'gcp'

/* ESMNT OS on Supabase: the plain client, with its own sign-in (two-step through Supabase MFA,
   see ./twoStep), Storage buckets and Realtime. Nothing is swapped. */
function supabaseClient() {
  if (!supaKey) throw new Error('VITE_SUPABASE_ANON_KEY must be set with VITE_SUPABASE_URL (see app/.env)')
  return createClient(supaUrl!, supaKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'esmnt-os-auth' } })
}

/* The Google Cloud backend (Quasar). The supabase-js client is kept only for its query builder:
   `supabase.from(...)` and `.rpc(...)` go to PostgREST behind our API (gcp/api), with the
   signed-in person's Google token. Sign-in, files and live updates are swapped for the
   Google Cloud versions in ./gcp, under the same names, so no page had to change. */
function realClient() {
  if (!url) throw new Error('VITE_API_URL must be set (see app/.env)')
  const c = createClient(url, 'quasar', { accessToken: getToken })
  const set = (k: string, v: unknown) => Object.defineProperty(c, k, { value: v, configurable: true, writable: true })
  set('auth', gcpAuth)
  set('storage', gcpStorage)
  set('channel', gcpChannel)
  set('removeChannel', gcpRemoveChannel)
  return c
}

/* `npm run dev:demo` swaps in a fake that keeps dummy data in the browser: no database, no
   sign-in. VITE_DEMO is only set by app/.env.demo, so a normal build never includes it. */
export const supabase: SupabaseClient = import.meta.env.VITE_DEMO === 'true'
  ? (await import('../demo/fakeSupabase')).fakeSupabase
  : BACKEND === 'supabase' ? supabaseClient() : realClient()
