// Quasar · designed and built by Haze
import { lastToastAt, markFailure, toast, friendly } from '../components/Toast'

/* Every save gets an answer. Each write the app sends to the database (an insert, update or
   delete through PostgREST, whether on Supabase or our own API) is watched here:
     - accepted  → "Saved" or "Removed", once per action however many rows it wrote
     - refused   → what went wrong, in plain words
   unless the screen said something itself in the meantime, which always wins. Writes the app
   makes on its own (no click or key just before) stay silent, and so do tables whose change
   is its own answer: a chat message appearing, a notification marked read. */

const QUIET = new Set(['notifications', 'chat_reads', 'chat_messages', 'course_progress', 'home_pins'])
const SETTLE = 350          // ms of no writes in flight before an action counts as finished
const GESTURE = 4000        // a write this long after the last click or key is the app's own

let lastGesture = 0
let inflight = 0
let timer: ReturnType<typeof setTimeout> | undefined
interface Batch { started: number; ok: number; removed: number; failed: string | null }
let batch: Batch | null = null

function finish() {
  const b = batch
  batch = null
  if (!b) return
  if (lastToastAt() >= b.started) return            // the screen already answered
  if (b.failed) toast.auto(b.failed, 'err')
  else if (b.ok || b.removed) toast.auto(b.removed && !b.ok ? 'Removed' : 'Saved', 'ok')
}
function settleSoon() {
  clearTimeout(timer)
  if (inflight === 0) timer = setTimeout(finish, SETTLE)
}

function describe(input: RequestInfo | URL, init?: RequestInit) {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  const m = /\/rest\/v1\/(rpc\/)?([A-Za-z0-9_]+)/.exec(url)
  if (!m || method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return null
  return { table: m[2], rpc: !!m[1], method }
}

async function reason(res: Response) {
  try {
    const j = await res.clone().json() as { message?: string; error?: string; code?: string }
    return friendly(j.message || j.error || j.code || `${res.status}`)
  } catch { return friendly(`${res.status}`) }
}

/** run one write and count it towards the action it belongs to; its result is passed through.
    ok(result) says whether it was accepted and, if not, why. Used by the fetch watcher below
    and by the demo's fake database, so both answer the same way. */
export async function watchWrite<T>(table: string, method: string, rpc: boolean, run: () => Promise<T>,
  ok: (r: T) => Promise<string | null>): Promise<T> {
  if (QUIET.has(table) || Date.now() - lastGesture >= GESTURE) return run()
  batch ??= { started: Date.now(), ok: 0, removed: 0, failed: null }
  const b = batch
  inflight++
  clearTimeout(timer)
  try {
    const r = await run()
    const why = await ok(r)
    if (why === null) { if (!rpc) { if (method === 'DELETE') b.removed++; else b.ok++ } }
    else { markFailure(); b.failed ??= why }
    return r
  } catch (e) {
    markFailure()
    b.failed ??= friendly(e)
    throw e
  } finally {
    inflight--
    settleSoon()
  }
}

let installed = false
export function installWriteFeedback() {
  if (installed || typeof window === 'undefined') return
  installed = true
  for (const ev of ['pointerdown', 'keydown', 'change', 'submit'] as const)
    addEventListener(ev, () => { lastGesture = Date.now() }, { capture: true, passive: true })

  const send = window.fetch.bind(window)
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const w = describe(input, init)
    if (!w) return send(input, init)
    return watchWrite(w.table, w.method, w.rpc, () => send(input, init), async res => (res.ok ? null : reason(res)))
  }
}

/* installed on import: main.tsx imports this first, before anything that talks to the database */
installWriteFeedback()

/* anything else that failed after a click with nobody catching it still gets said */
if (typeof window !== 'undefined') addEventListener('unhandledrejection', e => {
  const err = e.reason as { name?: string; message?: string } | undefined
  if (!err || err.name === 'AbortError' || err.name === 'CancelledError' || Date.now() - lastGesture >= GESTURE) return
  const at = Date.now()
  setTimeout(() => { if (lastToastAt() < at && !batch) toast.err(err) }, SETTLE + 100)
})
