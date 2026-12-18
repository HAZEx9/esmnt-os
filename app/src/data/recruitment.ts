// Quasar · designed and built by Haze
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useMe } from '../lib/auth'
import { useLive } from './realtime'
import { optimistic, tempId } from '../lib/optimistic'
import { notify } from './notices'
import { defaultStatus, stageName, toStage, type Stage } from '../domain/applicants'

/* HR › Recruitment: applications along the hiring path, each a full file (details, photo,
   resume, voice recording, a history and a scorecard per meeting), and a bank of interview
   questions. Whoever runs the floor only. */

export { STAGES, PATH, stageName, type Stage } from '../domain/applicants'

/** the Extra notes tab */
export interface Extra { age?: string; nationality?: string; other?: string }

export interface Application {
  id: string; name: string; email: string | null; phone: string | null; position: string; source: string
  stage: Stage; status: string; rating: number | null; notes: string; created_by: string | null; created_at: string; updated_at: string
  /** the staff record this application became, once hired */
  person_id: string | null
  name_ar: string; national_id: string | null; gender: string; nationality: string; citizenship: string; religion: string
  marital_status: string; dob: string | null; country: string; address: string; linkedin: string
  referred_by: string | null; first_time: boolean | null; worked_before: boolean | null; worked_period: string; has_license: boolean | null
  graduate: boolean | null; university: string; major: string; shift_id: string | null; start_date: string | null
  photo_path: string | null; resume_path: string | null; resume_name: string | null
  recording_path: string | null; recording_name: string | null; recording_type: string | null; recording_size: number | null
  extra: Extra
  /** system-made record number, and who or what sent them (person file; absent until the migration runs) */
  record_no?: number | null; heard_via?: string
  /** sent from the Legacy website: the reference they were shown, and every answer as they gave it (website intake) */
  reference?: string | null; web_form?: Record<string, string> | null
}
export type ApplicationPatch = Partial<Omit<Application, 'id' | 'created_at'>>

/* an application with every field present, whatever an older row (or the demo) stored */
const BLANK: Omit<Application, 'id' | 'name' | 'created_at' | 'updated_at'> = {
  email: null, phone: null, position: 'Sales agent', source: '', stage: 'new', status: '', rating: null, notes: '', created_by: null, person_id: null,
  name_ar: '', national_id: null, gender: '', nationality: '', citizenship: '', religion: '', marital_status: '', dob: null, country: '', address: '', linkedin: '',
  referred_by: null, first_time: null, worked_before: null, worked_period: '', has_license: null, graduate: null, university: '', major: '', shift_id: null, start_date: null,
  photo_path: null, resume_path: null, resume_name: null, recording_path: null, recording_name: null, recording_type: null, recording_size: null, extra: {},
}
const full = (r: Record<string, unknown>): Application => {
  const a = { ...BLANK, ...r } as Application
  a.stage = toStage(String(r.stage ?? 'new'))
  a.extra = (r.extra as Extra | null) ?? {}
  return a
}

export interface Question { id: string; text: string; position: string | null; sort: number; active: boolean; created_by: string | null; created_at: string }
export type Verdict = 'yes' | 'maybe' | 'no'
export type MeetingKind = 'first' | 'second' | 'panel'
export const MEETING_KINDS: { id: MeetingKind; name: string }[] = [
  { id: 'first', name: 'First interview' }, { id: 'second', name: 'Second interview' }, { id: 'panel', name: 'HR panel' },
]
export interface Interview {
  id: string; application_id: string; held_on: string; interviewer: string | null
  recording_path: string | null; recording_name: string | null; recording_type: string | null; recording_size: number | null
  summary: string; verdict: Verdict | null; created_at: string
  kind: MeetingKind; starts_at: string | null; ends_at: string | null; mode: 'individual' | 'group'; outcome: string
  ratings: Record<string, number>; form: Record<string, string>
}
const fullIv = (r: Record<string, unknown>): Interview => ({
  kind: 'first', starts_at: null, ends_at: null, mode: 'individual', outcome: '', ...r,
  ratings: (r.ratings as Record<string, number> | null) ?? {}, form: (r.form as Record<string, string> | null) ?? {},
} as Interview)
export interface Answer { interview_id: string; question_id: string; score: number | null; note: string }
interface InterviewSet { interviews: Interview[]; answers: Answer[] }

export interface AppEvent {
  id: string; application_id: string; kind: 'stage' | 'note' | 'system'
  from_stage: string | null; to_stage: string | null; status: string; text: string; created_by: string | null; created_at: string
}

export const appsKey = ['applications'] as const
export const questionsKey = ['interview-questions'] as const
const interviewsKey = (appId: string) => ['interviews', appId] as const
const eventsKey = (appId: string) => ['application-events', appId] as const

const BUCKET = 'recordings'
const FILES = 'applicant-files'
export const MAX_RECORDING = 200 * 1024 * 1024
export const MAX_FILE = 20 * 1024 * 1024
export const NOTE_MAX = 500
const fail = (error: { message: string } | null) => { if (error) throw new Error(error.message) }

/** enabled: false for logins that may not see applications (only full floor access may) */
export function useApplications(enabled = true) {
  useLive(['applications'], appsKey, enabled)
  return useQuery({
    queryKey: appsKey,
    enabled,
    queryFn: async (): Promise<Application[]> => {
      const { data, error } = await supabase.from('applications').select('*').order('created_at', { ascending: false })
      if (error) throw error
      return (data as Record<string, unknown>[]).map(full)
    },
  })
}

export function useQuestions() {
  useLive(['interview_questions'], questionsKey)
  return useQuery({
    queryKey: questionsKey,
    queryFn: async (): Promise<Question[]> => {
      const { data, error } = await supabase.from('interview_questions').select('*').order('sort')
      if (error) throw error
      return data as Question[]
    },
  })
}

export function useInterviews(appId: string | null) {
  useLive(['interviews', 'interview_answers'], interviewsKey(appId ?? ''), !!appId)
  return useQuery({
    queryKey: interviewsKey(appId ?? ''),
    enabled: !!appId,
    queryFn: async (): Promise<InterviewSet> => {
      const iv = await supabase.from('interviews').select('*').eq('application_id', appId!).order('held_on', { ascending: false })
      if (iv.error) throw iv.error
      const ids = (iv.data as Interview[]).map(i => i.id)
      const an = ids.length ? await supabase.from('interview_answers').select('*').in('interview_id', ids) : { data: [], error: null }
      if (an.error) throw an.error
      return { interviews: (iv.data as Record<string, unknown>[]).map(fullIv), answers: an.data as Answer[] }
    },
  })
}

export function useEvents(appId: string | null) {
  useLive(['application_events'], eventsKey(appId ?? ''), !!appId)
  return useQuery({
    queryKey: eventsKey(appId ?? ''),
    enabled: !!appId,
    queryFn: async (): Promise<AppEvent[]> => {
      const { data, error } = await supabase.from('application_events').select('*').eq('application_id', appId!).order('created_at', { ascending: false })
      if (error) throw error
      return data as AppEvent[]
    },
  })
}

/** a short-lived link to a private file: a recording, or (bucket 'applicant-files') a photo or resume */
export function useRecordingUrl(path: string | null, bucket: string = BUCKET) {
  return useQuery({
    queryKey: ['recording-url', bucket, path],
    enabled: !!path,
    staleTime: 50 * 60_000,                       // the link lasts an hour; ask again before it runs out
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path!, 3600)
      if (error) throw error
      return data.signedUrl
    },
  })
}
export const useFileUrl = (path: string | null) => useRecordingUrl(path, FILES)

export function useRecruit() {
  const qc = useQueryClient()
  const me = useMe()
  const by = me.person?.id ?? null
  const now = () => new Date().toISOString()

  async function logEvent(appId: string, row: Pick<AppEvent, 'kind'> & Partial<Pick<AppEvent, 'from_stage' | 'to_stage' | 'status' | 'text'>>) {
    const ev = { id: crypto.randomUUID(), application_id: appId, from_stage: null, to_stage: null, status: '', text: '', created_by: by, ...row }
    await optimistic<AppEvent[]>(qc, eventsKey(appId), l => [{ ...ev, created_at: now() }, ...l],
      async () => fail((await supabase.from('application_events').insert(ev)).error))
  }
  const updateApplication = async (id: string, patch: ApplicationPatch) => {
    await optimistic<Application[]>(qc, appsKey, l => l.map(a => (a.id === id ? { ...a, ...patch, updated_at: now() } : a)),
      async () => fail((await supabase.from('applications').update(patch).eq('id', id)).error))
  }

  return {
    /* ---- applications ---- */
    async addApplication(row: Pick<Application, 'name' | 'email' | 'phone' | 'position' | 'source' | 'notes'>) {
      const id = crypto.randomUUID()
      const ins = { ...row, id, stage: 'new' as Stage, status: defaultStatus('new'), rating: null, created_by: by, person_id: null }
      await optimistic<Application[]>(qc, appsKey, l => [full({ ...ins, id: tempId(), created_at: now(), updated_at: now() }), ...l],
        async () => fail((await supabase.from('applications').insert(ins)).error))
      await logEvent(id, { kind: 'system', text: `Application received for ${row.position}` }).catch(() => {})
    },
    updateApplication,
    /** move along the path (or to rejected), with the status it lands on and an optional note; logged in the history */
    async moveStage(a: Application, stage: Stage, status = defaultStatus(stage), note = '') {
      await updateApplication(a.id, { stage, status })
      await logEvent(a.id, { kind: 'stage', from_stage: a.stage, to_stage: stage, status, text: note.trim().slice(0, NOTE_MAX) })
      /* whoever added the applicant hears where they went, if someone else moved them */
      if (a.created_by && a.created_by !== by)
        await notify(a.created_by, 'recruit-stage', `${a.name} moved to ${stageName(stage)}`, `By ${me.person?.name ?? 'someone'}${status ? ` - ${status}` : ''}`, `/hr/recruitment/${a.id}`).catch(() => {})
    },
    async setStatus(a: Application, status: string) {
      if (status === a.status) return
      await updateApplication(a.id, { status })
      await logEvent(a.id, { kind: 'system', status, text: `Status set to ${status} in ${stageName(a.stage)}` })
    },
    addNote: (appId: string, text: string) => logEvent(appId, { kind: 'note', text: text.trim().slice(0, NOTE_MAX) }),
    logEvent,
    /** the application, its meetings, history, files and recordings */
    async removeApplication(a: Application) {
      const set = qc.getQueryData<InterviewSet>(interviewsKey(a.id))
      const recs = [a.recording_path, ...(set?.interviews ?? []).map(i => i.recording_path)].filter((p): p is string => !!p)
      const docs = [a.photo_path, a.resume_path].filter((p): p is string => !!p)
      await optimistic<Application[]>(qc, appsKey, l => l.filter(x => x.id !== a.id),
        async () => fail((await supabase.from('applications').delete().eq('id', a.id)).error))
      if (recs.length) await supabase.storage.from(BUCKET).remove(recs)
      if (docs.length) await supabase.storage.from(FILES).remove(docs)
    },

    /* ---- photo, resume and the application's own recording ---- */
    async uploadFile(a: Application, kind: 'photo' | 'resume', file: File) {
      if (kind === 'photo' && !file.type.startsWith('image/')) throw new Error('Choose an image for the photo.')
      if (kind === 'resume' && file.type !== 'application/pdf') throw new Error('The resume must be a PDF.')
      if (file.size > MAX_FILE) throw new Error('That file is larger than 20 MB.')
      const path = `${a.id}/${kind}-${Date.now()}-${file.name.replace(/[^\w.-]+/g, '_').slice(-60)}`
      const up = await supabase.storage.from(FILES).upload(path, file, { contentType: file.type, upsert: false })
      if (up.error) throw new Error(up.error.message)
      const old = kind === 'photo' ? a.photo_path : a.resume_path
      try { await updateApplication(a.id, kind === 'photo' ? { photo_path: path } : { resume_path: path, resume_name: file.name }) }
      catch (e) { await supabase.storage.from(FILES).remove([path]); throw e }
      if (old) await supabase.storage.from(FILES).remove([old])
      await logEvent(a.id, { kind: 'system', text: kind === 'photo' ? (old ? 'Photo replaced' : 'Photo added') : (old ? 'Resume replaced' : 'Resume added') }).catch(() => {})
    },
    async removeFile(a: Application, kind: 'photo' | 'resume') {
      const old = kind === 'photo' ? a.photo_path : a.resume_path
      if (!old) return
      await updateApplication(a.id, kind === 'photo' ? { photo_path: null } : { resume_path: null, resume_name: null })
      await supabase.storage.from(FILES).remove([old])
    },
    async uploadAppRecording(a: Application, file: File) {
      checkRecording(file)
      const path = `${a.id}/application-${Date.now()}-${file.name.replace(/[^\w.-]+/g, '_').slice(-60)}`
      const up = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false })
      if (up.error) throw new Error(up.error.message)
      try { await updateApplication(a.id, { recording_path: path, recording_name: file.name, recording_type: file.type, recording_size: file.size }) }
      catch (e) { await supabase.storage.from(BUCKET).remove([path]); throw e }
      if (a.recording_path) await supabase.storage.from(BUCKET).remove([a.recording_path])
    },
    async removeAppRecording(a: Application) {
      if (!a.recording_path) return
      await updateApplication(a.id, { recording_path: null, recording_name: null, recording_type: null, recording_size: null })
      await supabase.storage.from(BUCKET).remove([a.recording_path])
    },

    /* ---- the question bank ---- */
    async addQuestion(text: string, position: string | null) {
      const list = qc.getQueryData<Question[]>(questionsKey) ?? []
      const row = { text, position, sort: Math.max(0, ...list.map(q => q.sort)) + 1, active: true, created_by: by }
      await optimistic<Question[]>(qc, questionsKey, l => [...l, { ...row, id: tempId(), created_at: now() }],
        async () => fail((await supabase.from('interview_questions').insert(row)).error))
    },
    async updateQuestion(id: string, patch: Partial<Pick<Question, 'text' | 'position' | 'active'>>) {
      await optimistic<Question[]>(qc, questionsKey, l => l.map(q => (q.id === id ? { ...q, ...patch } : q)),
        async () => fail((await supabase.from('interview_questions').update(patch).eq('id', id)).error))
    },
    /** swap places with the neighbour above or below, among the questions shown */
    async moveQuestion(a: Question, b: Question) {
      await optimistic<Question[]>(qc, questionsKey,
        l => l.map(q => (q.id === a.id ? { ...q, sort: b.sort } : q.id === b.id ? { ...q, sort: a.sort } : q)).sort((x, y) => x.sort - y.sort),
        async () => {
          fail((await supabase.from('interview_questions').update({ sort: b.sort }).eq('id', a.id)).error)
          fail((await supabase.from('interview_questions').update({ sort: a.sort }).eq('id', b.id)).error)
        })
    },
    /** a question an interview has used is retired, so the interview keeps its wording;
        one never asked is deleted. Returns what happened. */
    async removeQuestion(q: Question): Promise<'retired' | 'deleted'> {
      const used = await supabase.from('interview_answers').select('question_id').eq('question_id', q.id).limit(1)
      fail(used.error)
      if (used.data?.length) {
        await this.updateQuestion(q.id, { active: false })
        return 'retired'
      }
      await optimistic<Question[]>(qc, questionsKey, l => l.filter(x => x.id !== q.id),
        async () => fail((await supabase.from('interview_questions').delete().eq('id', q.id)).error))
      return 'deleted'
    },

    /* ---- meetings (interviews) and their scorecards ---- */
    async scheduleMeeting(a: Application, m: Pick<Interview, 'held_on' | 'starts_at' | 'ends_at' | 'kind' | 'mode'>): Promise<string> {
      const id = crypto.randomUUID()
      const row = { id, application_id: a.id, interviewer: by, ...m }
      await optimistic<InterviewSet>(qc, interviewsKey(a.id), s => ({ ...s, interviews: [fullIv({
        ...row, recording_path: null, recording_name: null, recording_type: null, recording_size: null, summary: '', verdict: null, created_at: now(),
      }), ...s.interviews] }), async () => fail((await supabase.from('interviews').insert(row)).error))
      const kind = MEETING_KINDS.find(k => k.id === m.kind)?.name ?? 'Meeting'
      await logEvent(a.id, { kind: 'system', text: `${kind} scheduled for ${m.held_on}${m.starts_at ? ` at ${m.starts_at}` : ''}` }).catch(() => {})
      return id
    },
    async updateInterview(iv: Interview, patch: Partial<Pick<Interview, 'held_on' | 'interviewer' | 'summary' | 'verdict' | 'starts_at' | 'ends_at' | 'kind' | 'mode' | 'outcome' | 'ratings' | 'form'>>) {
      await optimistic<InterviewSet>(qc, interviewsKey(iv.application_id), s => ({ ...s, interviews: s.interviews.map(x => (x.id === iv.id ? { ...x, ...patch } : x)) }),
        async () => fail((await supabase.from('interviews').update(patch).eq('id', iv.id)).error))
      /* a meeting handed to someone else is theirs to know about */
      if (patch.interviewer && patch.interviewer !== iv.interviewer && patch.interviewer !== by) {
        const a = qc.getQueryData<Application[]>(appsKey)?.find(x => x.id === iv.application_id)
        const day = patch.held_on ?? iv.held_on, at = patch.starts_at ?? iv.starts_at
        await notify(patch.interviewer, 'recruit-meeting', `${me.person?.name ?? 'Someone'} gave you a meeting${a ? ` with ${a.name}` : ''}`,
          `${day}${at ? ` at ${at}` : ''}`, `/hr/recruitment/${iv.application_id}`).catch(() => {})
      }
    },
    async removeInterview(iv: Interview) {
      await optimistic<InterviewSet>(qc, interviewsKey(iv.application_id),
        s => ({ interviews: s.interviews.filter(x => x.id !== iv.id), answers: s.answers.filter(a => a.interview_id !== iv.id) }),
        async () => fail((await supabase.from('interviews').delete().eq('id', iv.id)).error))
      if (iv.recording_path) await supabase.storage.from(BUCKET).remove([iv.recording_path])
    },

    /* ---- meeting recordings ---- */
    /** upload a recording for a meeting, replacing (and deleting) any earlier one */
    async uploadRecording(iv: Interview, file: File) {
      checkRecording(file)
      const safe = file.name.replace(/[^\w.-]+/g, '_').slice(-80)
      const path = `${iv.application_id}/${iv.id}/${Date.now()}-${safe}`
      const up = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false })
      if (up.error) throw new Error(up.error.message)
      const patch = { recording_path: path, recording_name: file.name, recording_type: file.type, recording_size: file.size }
      try {
        await optimistic<InterviewSet>(qc, interviewsKey(iv.application_id), s => ({ ...s, interviews: s.interviews.map(x => (x.id === iv.id ? { ...x, ...patch } : x)) }),
          async () => fail((await supabase.from('interviews').update(patch).eq('id', iv.id)).error))
      } catch (e) {
        await supabase.storage.from(BUCKET).remove([path])        // do not leave an orphaned file behind
        throw e
      }
      if (iv.recording_path) await supabase.storage.from(BUCKET).remove([iv.recording_path])
    },
    async removeRecording(iv: Interview) {
      if (!iv.recording_path) return
      const patch = { recording_path: null, recording_name: null, recording_type: null, recording_size: null }
      await optimistic<InterviewSet>(qc, interviewsKey(iv.application_id), s => ({ ...s, interviews: s.interviews.map(x => (x.id === iv.id ? { ...x, ...patch } : x)) }),
        async () => fail((await supabase.from('interviews').update(patch).eq('id', iv.id)).error))
      await supabase.storage.from(BUCKET).remove([iv.recording_path])
    },
  }
}

function checkRecording(file: File) {
  if (!/^(audio|video)\//.test(file.type)) throw new Error('Choose an audio or video file.')
  if (file.size > MAX_RECORDING) throw new Error('That file is larger than 200 MB. Compress it or trim it first.')
}
