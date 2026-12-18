// Quasar · live updates for the web app, in place of Supabase realtime.
// The database calls pg_notify('quasar_live', <table>) after any change to a table the app
// watches (live.sql, run at start-up). This keeps one LISTEN connection per instance and passes each
// table name to every signed-in browser holding /live open (server-sent events). Only the
// name travels, never a row: the browser refetches through PostgREST, so row-level security
// still decides what each person sees.
import pg from 'pg'
import { readFileSync } from 'node:fs'

const CHANNEL = 'quasar_live'
const BEAT = 25_000          // a comment line now and then keeps proxies from closing a quiet stream
const LIFE = 50 * 60_000     // end each stream before the request timeout; the browser reconnects
const BATCH = 150            // changes this close together go out as one event

export function liveHub(config) {
  const clients = new Set()
  let pending = new Set(), flushAt = null

  function flush() {
    flushAt = null
    if (!pending.size) return
    const line = `data: ${[...pending].join(',')}\n\n`
    pending = new Set()
    for (const c of clients) c.res.write(line)
  }
  function changed(table) {
    if (!/^[a-z0-9_]{1,63}$/.test(table)) return
    pending.add(table)
    flushAt ??= setTimeout(flush, BATCH)
  }

  /* one listening connection, reconnected if it drops; a reconnect tells everyone to refetch */
  let wait = 1000
  async function listen(first = true) {
    const client = new pg.Client(config)
    client.on('error', () => {})
    try {
      await client.connect()
      await client.query(`listen ${CHANNEL}`)
      wait = 1000
      client.on('notification', n => changed(String(n.payload || '')))
      client.on('end', () => setTimeout(() => listen(false), wait))
      if (!first) for (const c of clients) c.res.write('event: resync\ndata: *\n\n')
    } catch (e) {
      console.error('live: listen failed', e.message)
      client.end().catch(() => {})
      wait = Math.min(wait * 2, 30_000)
      setTimeout(() => listen(false), wait)
    }
  }
  /* the triggers that send the notices: added where missing, one instance at a time. With
     LIVE_SETUP=false (the API's own limited database role cannot create triggers) this is left
     to gcp/db/setup.mjs, which runs live.sql as the owner after the migrations. */
  if (process.env.LIVE_SETUP !== 'false') (async () => {
    const c = new pg.Client(config)
    c.on('error', () => {})
    try {
      await c.connect()
      await c.query(`begin; select pg_advisory_xact_lock(7274); ${readFileSync(new URL('./live.sql', import.meta.url), 'utf8')}; commit;`)
      console.log('live: triggers ready')
    } catch (e) { console.error('live: could not set up triggers', e.message) }
    finally { c.end().catch(() => {}) }
  })()
  listen()

  /** GET /live for a signed-in caller: hold the response open as an event stream */
  function open(req, res, headers) {
    res.writeHead(200, {
      ...headers,
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
      Connection: 'keep-alive',
    })
    res.write(': hello\nretry: 2000\n\n')
    const c = { res }
    clients.add(c)
    const beat = setInterval(() => res.write(': beat\n\n'), BEAT)
    const life = setTimeout(() => res.end(), LIFE)
    const close = () => { clearInterval(beat); clearTimeout(life); clients.delete(c) }
    req.on('close', close)
    res.on('close', close)
  }

  return { open, size: () => clients.size }
}
