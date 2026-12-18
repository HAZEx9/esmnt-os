// Quasar · the public door for the Legacy website's forms.
//   POST /intake/v1/careers   a job application: fields, resume, photo, voice note → HR › Recruitment
//   POST /intake/v1/contact   any other form (contact for now) → HR › Website inbox
// Both take multipart/form-data (what the site's FormData sends), need no sign-in, and answer
// { ok: true, reference } or { ok: false, error } with a sentence the site can show as is.
//
// Spam: in order, a request is
//   1. refused unless it comes from one of INTAKE_ORIGINS (when set),
//   2. limited per sender (a salted hash of the IP) and overall, from intake.hits,
//   3. checked with reCAPTCHA Enterprise (when RECAPTCHA_SITE_KEY is set): a low score sends a
//      contact message to the Spam folder and refuses a very low-scoring application,
//   4. silently dropped (answered as if saved) when the hidden botcheck field is filled in or the
//      form was sent sooner than a person could have filled it in (started_at),
//   5. checked field by field: lengths, an email that looks like one, and files whose first bytes
//      really are a PDF, Word file, JPEG, PNG or audio recording, within the size limits.
import { createHash, randomUUID, randomBytes } from 'node:crypto'
import Busboy from 'busboy'
import { GoogleAuth } from 'google-auth-library'

const env = process.env
const MB = 1024 * 1024
const ORIGINS = (env.INTAKE_ORIGINS || '').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean)
const SALT = env.INTAKE_SALT || 'quasar-intake'
const PROJECT = env.GOOGLE_CLOUD_PROJECT || 'software-flair'
const RECAPTCHA_KEY = env.RECAPTCHA_SITE_KEY || ''
const RECAPTCHA_MIN = Number(env.RECAPTCHA_MIN_SCORE || 0.5)

/* What each form may send. Text fields not listed are dropped; files are sniffed, not trusted. */
const FORMS = {
  careers: {
    minSeconds: 30,                                  // nobody fills eight steps in less
    perHour: 3, perDay: 6,
    files: {
      resume_file:     { max: 5 * MB, kinds: ['pdf', 'doc', 'docx'], bucket: 'applicant-files', name: 'resume' },
      photo_file:      { max: 2 * MB, kinds: ['jpeg', 'png'], bucket: 'applicant-files', name: 'photo' },
      voice_recording: { max: 8 * MB, kinds: ['webm', 'ogg', 'mp4'], bucket: 'recordings', name: 'voice' },
    },
    required: ['first_name_en', 'last_name_en', 'email', 'phone', 'accept_terms', 'consent_data_processing'],
  },
  contact: {
    minSeconds: 3,
    perHour: 5, perDay: 20,
    files: {},
    required: ['name', 'email', 'message'],
  },
}
const ALL_PER_HOUR = Number(env.INTAKE_MAX_PER_HOUR || 300)   // across everyone: a flood stops here

const KINDS = {
  pdf:  { type: 'application/pdf', ext: 'pdf', test: b => b.subarray(0, 5).toString('latin1') === '%PDF-' },
  doc:  { type: 'application/msword', ext: 'doc', test: b => b.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0])) },
  docx: { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ext: 'docx',
          test: (b, name) => b.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) && /\.docx$/i.test(name) },
  jpeg: { type: 'image/jpeg', ext: 'jpg', test: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  png:  { type: 'image/png', ext: 'png', test: b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  webm: { type: 'audio/webm', ext: 'webm', test: b => b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])) },
  ogg:  { type: 'audio/ogg', ext: 'ogg', test: b => b.subarray(0, 4).toString('latin1') === 'OggS' },
  mp4:  { type: 'audio/mp4', ext: 'm4a', test: b => b.subarray(4, 8).toString('latin1') === 'ftyp' },
}

class Refusal extends Error { constructor(status, msg) { super(msg); this.status = status } }

/* ---------------------------------------------------------------- the request */
function originOf(req) {
  const o = req.headers.origin || ''
  if (o) return o.replace(/\/$/, '')
  try { return new URL(req.headers.referer || '').origin } catch { return '' }
}
/* Cloud Run puts the address it saw last in X-Forwarded-For; anything before it the client wrote. */
function ipOf(req) {
  const xff = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean)
  return xff[xff.length - 1] || req.socket.remoteAddress || ''
}
const hashIp = ip => createHash('sha256').update(SALT + '|' + ip).digest('hex').slice(0, 32)

function parse(req, spec) {
  return new Promise((resolve, reject) => {
    const type = String(req.headers['content-type'] || '')
    if (!/^multipart\/form-data/i.test(type)) return reject(new Refusal(415, 'Send the form as multipart/form-data.'))
    const fields = {}
    const files = {}
    let bb
    try {
      bb = Busboy({ headers: req.headers, limits: { fields: 120, fieldSize: 20_000, files: 3, fileSize: 8 * MB, parts: 130 } })
    } catch { return reject(new Refusal(400, 'The form could not be read.')) }
    bb.on('field', (k, v) => { if (k.length <= 60) fields[k] = v })
    bb.on('file', (k, stream, info) => {
      const rule = spec.files[k]
      if (!rule || files[k]) { stream.resume(); return }
      const chunks = []
      let size = 0
      stream.on('data', c => { size += c.length; if (size <= rule.max) chunks.push(c) })
      stream.on('limit', () => { size = Infinity })
      stream.on('end', () => { files[k] = { buf: Buffer.concat(chunks), size, name: String(info.filename || '').slice(0, 200) } })
    })
    bb.on('partsLimit', () => reject(new Refusal(413, 'The form has too many parts.')))
    bb.on('error', () => reject(new Refusal(400, 'The form could not be read.')))
    bb.on('close', () => resolve({ fields, files }))
    req.pipe(bb)
  })
}

/* ---------------------------------------------------------------- spam checks */
async function limits(db, form, ipHash) {
  const spec = FORMS[form]
  const { rows: [r] } = await db.query(
    `select count(*) filter (where ip_hash = $1 and form = $2 and at > now() - interval '1 hour' and outcome <> 'refused') as hour,
            count(*) filter (where ip_hash = $1 and form = $2 and at > now() - interval '1 day' and outcome <> 'refused') as day,
            count(*) filter (where at > now() - interval '1 hour') as everyone
       from intake.hits where at > now() - interval '1 day'`, [ipHash, form])
  return Number(r.hour) >= spec.perHour || Number(r.day) >= spec.perDay || Number(r.everyone) >= ALL_PER_HOUR
}
async function hit(db, form, ipHash, outcome) {
  await db.query('insert into intake.hits (ip_hash, form, outcome) values ($1, $2, $3)', [ipHash, form, outcome]).catch(() => {})
  if (Math.random() < 0.02) await db.query(`delete from intake.hits where at < now() - interval '8 days'`).catch(() => {})
}

let gauth
async function captchaScore(token, action) {
  if (!RECAPTCHA_KEY) return 1
  if (!token) return 0
  gauth ??= new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] })
  const client = await gauth.getClient()
  const { data } = await client.request({
    url: `https://recaptchaenterprise.googleapis.com/v1/projects/${PROJECT}/assessments`,
    method: 'POST',
    data: { event: { token, siteKey: RECAPTCHA_KEY, expectedAction: action } },
  })
  if (!data?.tokenProperties?.valid || data.tokenProperties.action !== action) return 0
  return Number(data.riskAnalysis?.score ?? 0)
}

/* ---------------------------------------------------------------- field helpers */
const clip = (s, n) => String(s ?? '').replace(/\u0000/g, '').trim().slice(0, n)
const EMAIL = /^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s]{2,}$/
const isoDate = s => (/^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : null)
const join = (...xs) => xs.map(x => clip(x, 80)).filter(Boolean).join(' ')
function reference() {
  const t = new Date().toISOString().slice(2, 10).replace(/-/g, '')
  return `LGC-${t}-${randomBytes(3).toString('hex').toUpperCase()}`
}
function sniff(file, rule) {
  if (file.size > rule.max) throw new Refusal(413, `A file is larger than ${Math.round(rule.max / MB)} MB.`)
  if (!file.size) return null
  const kind = rule.kinds.map(k => KINDS[k]).find(k => k.test(file.buf, file.name))
  if (!kind) throw new Refusal(415, 'One of the files is not a kind we accept.')
  return kind
}

/* ---------------------------------------------------------------- the forms */
async function saveCareers(ctx, f, files, score) {
  const { db, bucket } = ctx
  const ref = reference()                            // ours, never the browser's: it is unique in the table
  const name = join(f.first_name_en, f.second_name_en, f.third_name_en, f.last_name_en)
  if (!name) throw new Refusal(400, 'Please give your name.')

  const id = randomUUID()
  const kinds = {}
  for (const [k, rule] of Object.entries(FORMS.careers.files)) if (files[k]) kinds[k] = sniff(files[k], rule)
  const stored = {}
  const put = async (k) => {
    const rule = FORMS.careers.files[k]
    if (!kinds[k]) return
    const path = `web/${id}/${rule.name}.${kinds[k].ext}`
    await bucket.file(`${rule.bucket}/${path}`).save(files[k].buf, {
      contentType: kinds[k].type, resumable: false, preconditionOpts: { ifGenerationMatch: 0 },
      metadata: { contentDisposition: 'inline', metadata: { reference: ref } },
    })
    stored[k] = path
  }
  await Promise.all(Object.keys(kinds).map(put))

  /* every answer as sent, so nothing the form asked is lost even where the file has no column */
  const web = {}
  for (const [k, v] of Object.entries(f)) if (!['botcheck', 'captcha_token', 'started_at', 'reference'].includes(k)) web[k] = clip(v, 2000)

  const edu = clip(f.education_level, 40)
  const row = {
    id, reference: ref, name,
    name_ar: join(f.first_name_ar, f.father_name_ar, f.grandfather_name_ar, f.family_name_ar),
    email: clip(f.email, 200).toLowerCase() || null,
    phone: clip(f.phone, 40) || null,
    position: clip(f.job_title, 120) || 'Customer support agent',
    source: clip(`Website${f.referral_source ? ` (${clip(f.referral_source, 60)})` : ''}`, 100),
    stage: 'new',
    national_id: clip(f.national_id, 40).replace(/\s/g, '') || null,
    gender: clip(f.gender, 20), nationality: clip(f.nationality, 60), citizenship: clip(f.citizenship, 60),
    religion: clip(f.religion, 40), marital_status: clip(f.marital_status, 40),
    dob: isoDate(clip(f.date_of_birth, 10)),
    country: clip(f.country_of_residence, 60),
    address: [f.street_address, f.area, f.city].map(x => clip(x, 120)).filter(Boolean).join(', '),
    linkedin: clip(f.linkedin_url, 300),
    graduate: edu ? /bachelor|master|phd/i.test(edu) : null,
    major: clip(f.major, 120),
    start_date: isoDate(clip(f.available_start_date, 10)),
    photo_path: stored.photo_file ?? null,
    resume_path: stored.resume_file ?? null, resume_name: stored.resume_file ? clip(files.resume_file.name, 200) : null,
    recording_path: stored.voice_recording ?? null,
    recording_name: stored.voice_recording ? clip(files.voice_recording.name, 200) : null,
    recording_type: kinds.voice_recording?.type ?? null,
    recording_size: stored.voice_recording ? files.voice_recording.size : null,
    web_form: web,
  }
  const cols = Object.keys(row)
  try {
    await db.query(`insert into public.applications (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')})`,
      cols.map(c => row[c]))
  } catch (e) {
    await Promise.all(Object.entries(stored).map(([k, p]) => bucket.file(`${FORMS.careers.files[k].bucket}/${p}`).delete({ ignoreNotFound: true }).catch(() => {})))
    if (e.code === '23505') throw new Refusal(409, 'This application has already been sent.')
    throw e
  }
  const notes = [`Applied on the website, reference ${ref}.`]
  if (RECAPTCHA_KEY && score < RECAPTCHA_MIN) notes.push(`The website's bot check scored it ${score.toFixed(1)}: it may be spam.`)
  for (const text of notes) {
    await db.query(`insert into public.application_events (application_id, kind, to_stage, text) values ($1, 'system', 'new', $2)`, [id, text])
  }
  return ref
}

async function saveContact(ctx, form, f, score) {
  const { db } = ctx
  const message = clip(f.message, 5000)
  const links = (message.match(/https?:\/\//gi) || []).length
  const spam = (RECAPTCHA_KEY && score < RECAPTCHA_MIN) || links > 3
  const known = ['name', 'email', 'phone', 'message', 'botcheck', 'captcha_token', 'started_at', 'form']
  const data = {}
  for (const [k, v] of Object.entries(f)) if (!known.includes(k) && Object.keys(data).length < 40) data[k] = clip(v, 1000)
  await db.query(
    `insert into public.website_messages (form, name, email, phone, message, data, status) values ($1, $2, $3, $4, $5, $6, $7)`,
    [clip(f.form || form, 40), clip(f.name, 200), clip(f.email, 200).toLowerCase(), clip(f.phone, 40), message, data, spam ? 'spam' : 'new'])
  return null
}

/* ---------------------------------------------------------------- entry */
export function intakeCors(req) {
  const o = originOf(req)
  const allowed = !ORIGINS.length || ORIGINS.includes(o)
  return allowed && o ? { 'Access-Control-Allow-Origin': o, Vary: 'Origin' } : {}
}

export async function intake(req, res, form, ctx) {
  const cors = { ...intakeCors(req), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  const answer = (status, body) => { res.writeHead(status, cors); res.end(JSON.stringify(body)) }
  const spec = FORMS[form]
  if (!spec) return answer(404, { ok: false, error: 'Unknown form.' })
  const ipHash = hashIp(ipOf(req))

  try {
    if (ORIGINS.length && !ORIGINS.includes(originOf(req))) throw new Refusal(403, 'This form can only be sent from our website.')
    if (await limits(ctx.db, form, ipHash)) {
      await hit(ctx.db, form, ipHash, 'limited')
      throw new Refusal(429, 'Too many forms have been sent from here. Please try again later.')
    }
    const { fields: f, files } = await parse(req, spec)

    /* a person never fills the hidden field, and never finishes faster than this */
    const started = Number(f.started_at)
    const tooFast = !(started > 0) || Date.now() - started < spec.minSeconds * 1000
    if (f.botcheck || tooFast) {
      await hit(ctx.db, form, ipHash, 'spam')
      return answer(200, { ok: true, reference: form === 'careers' ? reference() : null })
    }

    for (const k of spec.required) if (!clip(f[k], 10)) throw new Refusal(400, 'Please fill in every required field.')
    if (!EMAIL.test(clip(f.email, 260))) throw new Refusal(400, 'That email address does not look right.')

    let score = 1
    try { score = await captchaScore(clip(f.captcha_token, 4000), form) } catch (e) { console.error('recaptcha', e.message) }
    if (form === 'careers' && RECAPTCHA_KEY && score < 0.3) {
      await hit(ctx.db, form, ipHash, 'spam')
      throw new Refusal(403, 'We could not send your application. Please try again, or email us your CV.')
    }

    const ref = form === 'careers' ? await saveCareers(ctx, f, files, score) : await saveContact(ctx, form, f, score)
    await hit(ctx.db, form, ipHash, 'saved')
    return answer(200, { ok: true, reference: ref })
  } catch (e) {
    if (e instanceof Refusal) {
      if (e.status !== 429) await hit(ctx.db, form, ipHash, 'refused')
      req.resume()
      return answer(e.status, { ok: false, error: e.message })
    }
    console.error('intake', e)
    return answer(500, { ok: false, error: 'Something went wrong on our side. Please try again in a few minutes.' })
  }
}
