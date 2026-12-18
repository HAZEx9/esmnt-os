// Quasar · malware scanner. Cloud Run service `quasar-scanner`, private (callers need run.invoker).
//   POST /          an Eventarc "object finalized" event for the files bucket: scan that file
//   POST /refresh   fetch new virus definitions and reload them (Cloud Scheduler, every 3 hours)
//   POST /sweep     scan every file not yet marked as scanned (one-off, or after an outage)
// A clean file gets metadata scan=clean. An infected one is copied to the quarantine bucket,
// removed from the files bucket, and logged as an ALERT with audit=true, which the security
// alert policy emails. A file that cannot be scanned answers 500 so Eventarc retries it.
import http from 'node:http'
import { spawn, execFile } from 'node:child_process'
import { createWriteStream, existsSync } from 'node:fs'
import { unlink } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { randomUUID } from 'node:crypto'
import { Storage } from '@google-cloud/storage'

const env = process.env
const PORT = Number(env.PORT || 8080)
const FILES = env.FILES_BUCKET || 'software-flair-quasar-files-us'
const QUARANTINE = env.QUARANTINE_BUCKET || 'software-flair-quasar-quarantine-us'
const SOCKET = '/tmp/clamd.ctl'
const storage = new Storage()

const log = (severity, message, extra = {}) => console.log(JSON.stringify({ severity, message, ...extra }))
const run = (cmd, args) => new Promise(resolve => execFile(cmd, args, { maxBuffer: 1 << 20 }, (err, stdout, stderr) =>
  resolve({ code: err ? (typeof err.code === 'number' ? err.code : 2) : 0, out: `${stdout}${stderr}`.trim() })))

/* clamd: started once, kept running; the handler waits until its socket answers */
let ready = false
function startClamd() {
  const p = spawn('clamd', ['--config-file=/etc/clamav/clamd.conf'], { stdio: ['ignore', 'inherit', 'inherit'] })
  p.on('exit', code => { ready = false; log('ERROR', `clamd exited (${code}), restarting`); setTimeout(startClamd, 2000) })
}
async function waitReady() {
  for (let i = 0; i < 300 && !ready; i++) {
    if (existsSync(SOCKET) && (await run('clamdscan', ['--ping', '1'])).code === 0) { ready = true; break }
    await new Promise(r => setTimeout(r, 1000))
  }
  if (!ready) throw new Error('clamd did not start')
}
let engine = ''
async function version() { engine = (await run('clamdscan', ['--version'])).out.split('\n')[0] }

async function scan(bucketName, name) {
  if (bucketName !== FILES) return { skipped: 'other bucket' }
  const file = storage.bucket(bucketName).file(name)
  const [exists] = await file.exists()
  if (!exists) return { skipped: 'gone' }
  const [meta] = await file.getMetadata()
  if (meta.metadata?.scan) return { skipped: `already ${meta.metadata.scan}` }
  const tmp = `/tmp/scan-${randomUUID()}`
  try {
    await pipeline(file.createReadStream(), createWriteStream(tmp))
    const r = await run('clamdscan', ['--no-summary', '--infected', '--fdpass', tmp])
    if (r.code === 0) {
      await file.setMetadata({ metadata: { scan: 'clean', scannedAt: new Date().toISOString(), engine } })
      log('INFO', 'clean', { bucket: bucketName, name })
      return { clean: true }
    }
    if (r.code === 1) {
      const signature = (r.out.match(/: (.+) FOUND/) || [])[1] || 'unknown'
      await file.copy(storage.bucket(QUARANTINE).file(`${bucketName}/${name}`), {
        metadata: { metadata: { scan: 'infected', signature, scannedAt: new Date().toISOString(), engine } },
      })
      await file.delete({ ignoreNotFound: true })
      log('ALERT', `Malware found and quarantined: ${signature}`, { audit: true, action: 'file.infected', bucket: bucketName, name, signature, quarantine: `${QUARANTINE}/${bucketName}/${name}` })
      return { infected: signature }
    }
    throw new Error(`clamdscan failed: ${r.out.slice(0, 300)}`)
  } finally {
    await unlink(tmp).catch(() => {})
  }
}

async function refresh() {
  const f = await run('freshclam', ['--config-file=/etc/clamav/freshclam.conf', '--stdout'])
  const reload = await run('clamdscan', ['--reload'])
  await version()
  log('INFO', 'definitions refreshed', { freshclam: f.code, reload: reload.code, engine })
  return { freshclam: f.code, reload: reload.code, engine }
}

async function sweep() {
  const [files] = await storage.bucket(FILES).getFiles()
  const out = { scanned: 0, infected: [], skipped: 0, failed: [] }
  for (const f of files) {
    try {
      const r = await scan(FILES, f.name)
      if (r.skipped) out.skipped++; else out.scanned++
      if (r.infected) out.infected.push(f.name)
    } catch (e) { out.failed.push(f.name); log('ERROR', 'sweep scan failed', { name: f.name, error: e.message }) }
  }
  log('NOTICE', 'sweep finished', { audit: true, action: 'file.sweep', ...out })
  return out
}

async function body(req) {
  let s = ''
  for await (const c of req) { s += c; if (s.length > 1e6) throw new Error('too big') }
  return s ? JSON.parse(s) : {}
}
function send(res, status, obj) { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)) }

/* listen at once (Cloud Run's start-up check), load the definitions meanwhile; a scan that
   arrives before clamd is ready waits for it, or answers 503 so Eventarc tries again */
startClamd()
const starting = waitReady().then(version).then(() => log('INFO', `scanner ready: ${engine}`))
starting.catch(e => log('ERROR', e.message))

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x')
    if (req.method === 'GET' && url.pathname === '/healthz') return send(res, ready ? 200 : 503, { ok: ready, engine })
    if (req.method !== 'POST') return send(res, 404, { error: 'Not found' })
    if (!ready) {
      await Promise.race([starting, new Promise(r => setTimeout(r, 120_000))])
      if (!ready) return send(res, 503, { error: 'starting' })
    }
    if (url.pathname === '/refresh') return send(res, 200, await refresh())
    if (url.pathname === '/sweep') return send(res, 200, await sweep())
    if (url.pathname === '/') {
      const ev = await body(req)                              // the event's data: a Cloud Storage object
      const bucketName = ev.bucket || req.headers['ce-subject']?.split('/')[1]
      if (!bucketName || !ev.name) return send(res, 400, { error: 'Not a storage event' })
      return send(res, 200, await scan(bucketName, ev.name))
    }
    return send(res, 404, { error: 'Not found' })
  } catch (e) {
    log('ERROR', 'scan failed', { error: e.message })
    send(res, 500, { error: 'scan failed' })
  }
}).listen(PORT, () => log('INFO', `listening on ${PORT}`))
