// Quasar · designed and built by Haze
// Files on announcements: pictures, video and documents, kept in Cloud Storage under
//   announcements/<poster's person id>/<random id>/<file name>
// Upload links only for people who may post (can_announce), each checked for type, extension
// and size, written once (no overwrite) and capped by Cloud Storage itself. Read links for any
// staff member. Removal for the poster (their own folder) or a supervisor.
import { randomUUID } from 'node:crypto'

const MB = 1024 * 1024
/* kind → largest size, and the types with the extensions each may carry */
export const ANNOUNCEMENT_FILES = {
  image: { max: 15 * MB, types: {
    'image/jpeg': ['jpg', 'jpeg'], 'image/png': ['png'], 'image/gif': ['gif'], 'image/webp': ['webp'],
    'image/heic': ['heic'], 'image/heif': ['heif'],
  } },
  video: { max: 200 * MB, types: {
    'video/mp4': ['mp4', 'm4v'], 'video/webm': ['webm'], 'video/quicktime': ['mov'],
  } },
  file: { max: 25 * MB, types: {
    'application/pdf': ['pdf'],
    'application/msword': ['doc'],
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['docx'],
    'application/vnd.ms-excel': ['xls'],
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['xlsx'],
    'application/vnd.ms-powerpoint': ['ppt'],
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['pptx'],
    'text/plain': ['txt'], 'text/csv': ['csv'],
    'application/zip': ['zip'], 'application/x-zip-compressed': ['zip'],
  } },
}
export function kindOf(type) {
  for (const [kind, k] of Object.entries(ANNOUNCEMENT_FILES)) if (k.types[type]) return kind
  return null
}
/* a file name safe in a path and a header: letters, digits, space, dot, dash, underscore */
export function safeName(name) {
  const s = String(name ?? '').normalize('NFKC').replace(/[^\p{L}\p{N} ._-]+/gu, '_').replace(/^[ .]+|[ .]+$/g, '').slice(-100)
  return s || 'file'
}
/* checks an upload request; returns { error } or { kind, type, name } */
export function checkUpload({ name, contentType, size }) {
  const type = String(contentType ?? '').toLowerCase()
  const kind = kindOf(type)
  if (!kind) return { error: 'That kind of file cannot go on an announcement. Use a picture, a video, a PDF, an Office file, text or a zip.' }
  const clean = safeName(name)
  const ext = clean.includes('.') ? clean.split('.').pop().toLowerCase() : ''
  if (!ANNOUNCEMENT_FILES[kind].types[type].includes(ext)) return { error: `The file name does not match its type (${type}).` }
  const n = Number(size), max = ANNOUNCEMENT_FILES[kind].max
  if (!(n > 0)) return { error: 'That file is empty.' }
  if (n > max) return { error: `${kind === 'image' ? 'Pictures' : kind === 'video' ? 'Videos' : 'Files'} can be up to ${max / MB} MB.` }
  return { kind, type, name: clean, max }
}
/* <person>/<uuid>/<name>, nothing else */
export function annPath(p) {
  const s = String(p ?? '')
  const parts = s.split('/')
  if (s.length > 300 || parts.length !== 3 || parts.some(x => !x || x === '.' || x === '..')) return null
  if (!/^[0-9a-f-]{36}$/.test(parts[1])) return null
  return s
}

export async function announcementFiles(req, res, user, what, { bucket, rule, rpc, send, readJson }) {
  let body
  try { body = await readJson(req) } catch { return send(res, 400, { error: 'Bad request' }) }
  const file = p => bucket.file(`announcements/${p}`)

  if (what === 'upload-url') {
    if (!(await rule(user, 'can_announce'))) return send(res, 403, { error: 'You do not have permission to post announcements.' })
    const me = await rpc(user, 'my_person')
    if (typeof me !== 'string' || !me) return send(res, 403, { error: 'Your login is not linked to a person.' })
    const ok = checkUpload(body)
    if (ok.error) return send(res, 400, { error: ok.error })
    const path = `${me}/${randomUUID()}/${ok.name}`
    const headers = { 'x-goog-if-generation-match': '0', 'x-goog-content-length-range': `1,${ok.max}` }
    const [url] = await file(path).getSignedUrl({
      version: 'v4', action: 'write', expires: Date.now() + 15 * 60_000,
      contentType: ok.type, extensionHeaders: headers,
    })
    return send(res, 200, { url, headers: { 'Content-Type': ok.type, ...headers }, path, name: ok.name, type: ok.type, kind: ok.kind })
  }

  if (what === 'read-url') {
    if (!(await rule(user, 'me_staff'))) return send(res, 403, { error: 'Sign in as staff first.' })
    const paths = (Array.isArray(body.paths) ? body.paths : [body.path]).slice(0, 100).map(annPath).filter(Boolean)
    const secs = Math.min(Math.max(Number(body.expiresIn) || 3600, 60), 24 * 3600)
    const urls = {}
    await Promise.all(paths.map(async p => {
      const name = p.split('/').pop()
      const inline = /\.(jpe?g|png|gif|webp|heic|heif|mp4|m4v|webm|mov|pdf)$/i.test(name)
      const [u] = await file(p).getSignedUrl({
        version: 'v4', action: 'read', expires: Date.now() + secs * 1000,
        responseDisposition: `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(name)}`,
      })
      urls[p] = u
    }))
    return send(res, 200, { urls, signedUrl: urls[paths[0]] })
  }

  if (what === 'remove') {
    const me = await rpc(user, 'my_person')
    const boss = await rule(user, 'me_supervisor')
    const paths = (Array.isArray(body.paths) ? body.paths : []).slice(0, 50).map(annPath).filter(Boolean)
    const mine = paths.filter(p => boss || (me && p.startsWith(`${me}/`)))
    if (mine.length < paths.length) return send(res, 403, { error: 'You can only remove your own files.' })
    await Promise.all(mine.map(p => file(p).delete({ ignoreNotFound: true })))
    return send(res, 200, { removed: mine })
  }
  return send(res, 404, { error: 'Not found' })
}
