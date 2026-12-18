// ESMNT OS · built on Quasar by Haze
/* intake: the public door for the website's forms, on Supabase.
     POST /functions/v1/intake/careers   a job application: fields, CV, photo, voice note → Recruitment
     POST /functions/v1/intake/contact   any other form → Website inbox
   Both take multipart/form-data, need no sign-in (deploy with --no-verify-jwt), and answer
   { ok: true, reference } or { ok: false, error } with a sentence the site can show as is.

   Spam, in order: only INTAKE_ORIGINS may send (when set); limits per sender (a salted hash of
   the address) and overall; reCAPTCHA v3 when RECAPTCHA_SECRET is set; a filled hidden
   "botcheck" field or a form sent faster than a person could fill it is answered as saved but
   dropped; then every field and file is checked (files by their first bytes, not their name).

   Secrets (all optional): INTAKE_ORIGINS (comma separated), INTAKE_SALT, INTAKE_MAX_PER_HOUR,
   INTAKE_REF_PREFIX (default ESM), RECAPTCHA_SECRET, RECAPTCHA_MIN_SCORE (default 0.5). */
import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { clip, EMAIL, isoDate, join, MB, Refusal, sniff, type FileRule, type Upload } from './lib.ts'

const env = (k: string) => Deno.env.get(k) ?? ''
const ORIGINS = env('INTAKE_ORIGINS').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean)
const SALT = env('INTAKE_SALT') || 'esmnt-intake'
const ALL_PER_HOUR = Number(env('INTAKE_MAX_PER_HOUR') || 300)
const PREFIX = env('INTAKE_REF_PREFIX') || 'ESM'
const RECAPTCHA = env('RECAPTCHA_SECRET')
const RECAPTCHA_MIN = Number(env('RECAPTCHA_MIN_SCORE') || 0.5)

const FORMS: Record<string, { minSeconds: number; perHour: number; perDay: number; files: Record<string, FileRule>; required: string[] }> = {
  careers: {
    minSeconds: 30, perHour: 3, perDay: 6,
    files: {
      resume_file: { max: 5 * MB, kinds: ['pdf', 'doc', 'docx'], bucket: 'applicant-files', name: 'resume' },
      photo_file: { max: 2 * MB, kinds: ['jpeg', 'png'], bucket: 'applicant-files', name: 'photo' },
      voice_recording: { max: 8 * MB, kinds: ['webm', 'ogg', 'mp4'], bucket: 'recordings', name: 'voice' },
    },
    required: ['first_name_en', 'last_name_en', 'email', 'phone', 'accept_terms', 'consent_data_processing'],
  },
  contact: { minSeconds: 3, perHour: 5, perDay: 20, files: {}, required: ['name', 'email', 'message'] },
}

function reference() {
  const t = new Date().toISOString().slice(2, 10).replace(/-/g, '')
  const r = crypto.getRandomValues(new Uint8Array(3))
  return `${PREFIX}-${t}-${[...r].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase()}`
}
async function hashIp(ip: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${SALT}|${ip}`))
  return [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 32)
}
function originOf(req: Request) {
  const o = req.headers.get('origin')
  if (o) return o.replace(/\/$/, '')
  try { return new URL(req.headers.get('referer') ?? '').origin } catch { return '' }
}
const ipOf = (req: Request) => req.headers.get('cf-connecting-ip') ?? (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim()

async function captchaScore(token: string, action: string) {
  if (!RECAPTCHA) return 1
  if (!token) return 0
  const r = await fetch('https://www.google.com/recaptcha/api/siteverify', { method: 'POST', body: new URLSearchParams({ secret: RECAPTCHA, response: token }) })
  const j = await r.json().catch(() => ({}))
  if (!j.success || (j.action && j.action !== action)) return 0
  return Number(j.score ?? 0)
}

async function saveCareers(db: SupabaseClient, f: Record<string, string>, files: Record<string, Upload>, score: number) {
  const ref = reference()
  const name = join(f.first_name_en, f.second_name_en, f.third_name_en, f.last_name_en)
  if (!name) throw new Refusal(400, 'Please give your name.')
  const id = crypto.randomUUID()
  const spec = FORMS.careers.files
  const kinds: Record<string, ReturnType<typeof sniff>> = {}
  for (const [k, rule] of Object.entries(spec)) if (files[k]) kinds[k] = sniff(files[k], rule)
  const stored: Record<string, string> = {}
  const undo = () => Promise.all(Object.entries(stored).map(([k, p]) => db.storage.from(spec[k].bucket).remove([p])))
  for (const k of Object.keys(kinds)) {
    const kind = kinds[k]
    if (!kind) continue
    const path = `web/${id}/${spec[k].name}.${kind.ext}`
    const { error } = await db.storage.from(spec[k].bucket).upload(path, files[k].buf, { contentType: kind.type, upsert: false })
    if (error) { await undo(); throw error }
    stored[k] = path
  }
  const web: Record<string, string> = {}
  for (const [k, v] of Object.entries(f)) if (!['botcheck', 'captcha_token', 'started_at', 'reference'].includes(k)) web[k] = clip(v, 2000)
  const edu = clip(f.education_level, 40)
  const row = {
    id, reference: ref, name,
    name_ar: join(f.first_name_ar, f.father_name_ar, f.grandfather_name_ar, f.family_name_ar),
    email: clip(f.email, 200).toLowerCase() || null,
    phone: clip(f.phone, 40) || null,
    position: clip(f.job_title, 120) || 'General application',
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
  const { error } = await db.from('applications').insert(row)
  if (error) {
    await undo()
    if (error.code === '23505') throw new Refusal(409, 'This application has already been sent.')
    throw error
  }
  const notes = [`Applied on the website, reference ${ref}.`]
  if (RECAPTCHA && score < RECAPTCHA_MIN) notes.push(`The website's bot check scored it ${score.toFixed(1)}: it may be spam.`)
  await db.from('application_events').insert(notes.map(text => ({ application_id: id, kind: 'system', to_stage: 'new', text })))
  return ref
}

async function saveContact(db: SupabaseClient, form: string, f: Record<string, string>, score: number) {
  const message = clip(f.message, 5000)
  const links = (message.match(/https?:\/\//gi) ?? []).length
  const spam = (RECAPTCHA && score < RECAPTCHA_MIN) || links > 3
  const known = ['name', 'email', 'phone', 'message', 'botcheck', 'captcha_token', 'started_at', 'form']
  const data: Record<string, string> = {}
  for (const [k, v] of Object.entries(f)) if (!known.includes(k) && Object.keys(data).length < 40) data[k] = clip(v, 1000)
  const { error } = await db.from('website_messages').insert({
    form: clip(f.form || form, 40), name: clip(f.name, 200), email: clip(f.email, 200).toLowerCase(),
    phone: clip(f.phone, 40), message, data, status: spam ? 'spam' : 'new',
  })
  if (error) throw error
  return null
}

async function handle(req: Request): Promise<Response> {
  const o = originOf(req)
  const allowed = !ORIGINS.length || ORIGINS.includes(o)
  const cors: Record<string, string> = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(allowed && o ? { 'Access-Control-Allow-Origin': o, Vary: 'Origin' } : {}) }
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'content-type' } })
  const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: cors })
  const form = new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? ''
  const spec = FORMS[form]
  if (!spec || req.method !== 'POST') return answer(404, { ok: false, error: 'Unknown form.' })

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })
  const ipHash = await hashIp(ipOf(req))
  const hit = (outcome: string) => db.rpc('intake_hit', { p_form: form, p_ip: ipHash, p_outcome: outcome }).then(() => {}, () => {})

  try {
    if (!allowed) throw new Refusal(403, 'This form can only be sent from our website.')
    const lim = await db.rpc('intake_limited', { p_form: form, p_ip: ipHash, per_hour: spec.perHour, per_day: spec.perDay, all_per_hour: ALL_PER_HOUR })
    if (lim.data === true) { await hit('limited'); throw new Refusal(429, 'Too many forms have been sent from here. Please try again later.') }

    if (!/^multipart\/form-data/i.test(req.headers.get('content-type') ?? '')) throw new Refusal(415, 'Send the form as multipart/form-data.')
    if (Number(req.headers.get('content-length') ?? 0) > 16 * MB) throw new Refusal(413, 'The form is too large.')
    let fd: FormData
    try { fd = await req.formData() } catch { throw new Refusal(400, 'The form could not be read.') }
    const f: Record<string, string> = {}
    const files: Record<string, Upload> = {}
    let parts = 0
    for (const [k, v] of fd.entries()) {
      if (++parts > 130) throw new Refusal(413, 'The form has too many parts.')
      if (typeof v === 'string') { if (k.length <= 60) f[k] = v.slice(0, 20_000) }
      else if (spec.files[k] && !files[k]) files[k] = { buf: new Uint8Array(await v.arrayBuffer()), size: v.size, name: clip(v.name, 200) }
    }

    const started = Number(f.started_at)
    const tooFast = !(started > 0) || Date.now() - started < spec.minSeconds * 1000
    if (f.botcheck || tooFast) { await hit('spam'); return answer(200, { ok: true, reference: form === 'careers' ? reference() : null }) }

    for (const k of spec.required) if (!clip(f[k], 10)) throw new Refusal(400, 'Please fill in every required field.')
    if (!EMAIL.test(clip(f.email, 260))) throw new Refusal(400, 'That email address does not look right.')

    let score = 1
    try { score = await captchaScore(clip(f.captcha_token, 4000), form) } catch (e) { console.error('recaptcha', (e as Error).message) }
    if (form === 'careers' && RECAPTCHA && score < 0.3) { await hit('spam'); throw new Refusal(403, 'We could not send your application. Please try again, or email us your CV.') }

    const ref = form === 'careers' ? await saveCareers(db, f, files, score) : await saveContact(db, form, f, score)
    await hit('saved')
    return answer(200, { ok: true, reference: ref })
  } catch (e) {
    if (e instanceof Refusal) { if (e.status !== 429) await hit('refused'); return answer(e.status, { ok: false, error: e.message }) }
    console.error('intake', (e as Error)?.message ?? e)
    return answer(500, { ok: false, error: 'Something went wrong on our side. Please try again in a few minutes.' })
  }
}

Deno.serve(handle)
