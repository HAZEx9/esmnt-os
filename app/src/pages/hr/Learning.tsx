// Quasar · designed and built by Haze
import { useMemo, useState, type FormEvent } from 'react'
import { useMe } from '../../lib/auth'
import { useShifts } from '../../data/people'
import { useLearning, useLearningAdmin, useTrainingMinutes, type Assignment, type Course, type CourseKind, type Progress } from '../../data/learning'
import { notify } from '../../data/notices'
import { BREAK_ALLOWANCE, JLL } from '../../domain/constants'
import { BODIES, QUIZZES, type CourseFacts } from '../../domain/course'
import { addDays, dur, todayYmd } from '../../domain/dates'
import { ask } from '../../components/Ask'
import { toast } from '../../components/Toast'
import { PersonPick } from '../../components/PersonPick'
import { CourseGame } from './CourseGame'
import '../../styles/ops.css'
import '../../styles/learning.css'
import { PageSkeleton } from '../../components/Skeleton'

const KINDS: Record<CourseKind, string> = { core: 'Core', product: 'Product', compliance: 'Compliance', skills: 'Skills' }
const statusOf = (a: Assignment, today: string) => (a.status === 'done' ? 'done' : a.due && a.due < today ? 'overdue' : a.status)

/* Course text is plain: "## " starts a heading, "- " a bullet, a blank line a paragraph. */
function CourseText({ body }: { body: string }) {
  const out: React.ReactNode[] = []
  let list: string[] = []
  const flush = () => { if (list.length) { out.push(<ul key={out.length}>{list.map((l, i) => <li key={i}>{l}</li>)}</ul>); list = [] } }
  for (const line of String(body || '').split(/\r?\n/)) {
    const t = line.trim()
    if (!t) { flush(); continue }
    if (t.startsWith('## ')) { flush(); out.push(<h4 key={out.length}>{t.slice(3)}</h4>); continue }
    if (t.startsWith('- ')) { list.push(t.slice(2)); continue }
    flush(); out.push(<p key={out.length}>{t}</p>)
  }
  flush()
  return <>{out.length ? out : <p className="tnote">Nothing written for this one yet.</p>}</>
}

/* HR › L&D: the course catalogue and who is on what. Leads build the catalogue and assign;
   everyone marks their own progress. Time in training comes from the clock. */
export function Learning() {
  const me = useMe()
  const q = useLearning()
  const shifts = useShifts().data ?? []
  const admin = useLearningAdmin()
  const [pid, setPid] = useState(me.person?.id ?? '')
  const [reading, setReading] = useState<string | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const [form, setForm] = useState<'course' | 'assign' | null>(null)
  const trainingMins = useTrainingMinutes(pid).data ?? 0
  const myId = me.person?.id ?? ''

  /* the facts the generated course is written from, for the person reading it */
  const facts = useMemo<CourseFacts>(() => {
    const list = shifts.map(s => {
      const a = +s.start_time.slice(0, 2) * 60 + +s.start_time.slice(3), b = +s.end_time.slice(0, 2) * 60 + +s.end_time.slice(3)
      const d = b - a
      return { id: s.id, name: s.name, start: s.start_time, end: s.end_time, spanMin: d <= 0 ? d + 1440 : d }
    })
    const mine = list.find(s => s.id === me.person?.shift_id) ?? list[0]
    return { shifts: list, fullDayMin: Math.min(JLL.DAY * 60, Math.max(0, (mine?.spanMin ?? 540) - BREAK_ALLOWANCE)) }
  }, [shifts, me.person?.shift_id])

  if (!q.data || !me.person) return <PageSkeleton />
  const { courses, assigned, progress } = q.data
  const today = todayYmd()
  const lead = me.can.full
  const name = (id: string | null) => me.everyone.find(p => p.id === id)?.name ?? '—'
  const course = (id: string) => courses.find(c => c.id === id)
  const bodyOf = (c: Course) => (c.quiz && BODIES[c.quiz] ? BODIES[c.quiz](facts) : c.body)
  const quizOf = (c: Course) => (c.quiz && QUIZZES[c.quiz] ? QUIZZES[c.quiz](facts) : null)
  const progOf = (c: Course): Progress => progress.find(p => p.person_id === myId && p.course_id === c.id) ?? { person_id: myId, course_id: c.id, cleared: {}, accuracy: {}, boss: false, boss_accuracy: null }

  const mine = assigned.filter(a => a.person_id === pid).sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''))
  const done = mine.filter(a => statusOf(a, today) === 'done').length
  const late = mine.filter(a => statusOf(a, today) === 'overdue').length
  const run = (p: Promise<unknown>) => p.catch(e => toast((e as Error).message))

  const playingCourse = playing ? course(playing) : undefined
  const readingCourse = reading ? course(reading) : undefined

  return (
    <div className="page wide">
      <div className="tbar">
        <div className="tdayhead"><b>Learning and development</b><small>{name(pid)}</small></div>
        <PersonPick value={pid} onChange={setPid} />
        {lead && <>
          <button className="btn" onClick={() => setForm(f => (f === 'assign' ? null : 'assign'))}>Assign a course</button>
          <button className="btn ghost" onClick={() => setForm(f => (f === 'course' ? null : 'course'))}>New course</button>
        </>}
        <div className="tchips">
          <span className="chip">Assigned <b>{mine.length}</b></span>
          <span className="chip good">Done <b>{done}</b></span>
          <span className={`chip${late ? ' bad' : ''}`}>Overdue <b>{late}</b></span>
          <span className="chip">Time in training <b>{dur(trainingMins)}</b></span>
        </div>
      </div>

      {form === 'course' && <NewCourse onDone={() => setForm(null)} />}
      {form === 'assign' && <AssignForm courses={courses} assigned={assigned} preselect={pid !== myId ? pid : ''} onDone={() => setForm(null)} />}

      {playingCourse && quizOf(playingCourse) ? (
        <CourseGame title={playingCourse.name} quiz={quizOf(playingCourse)!} progress={progOf(playingCourse)} onQuit={() => setPlaying(null)}
          onSave={(p, bossBeaten) => {
            run(admin.saveProgress(p))
            /* clearing the boss is what finishing the course means */
            if (bossBeaten) for (const a of assigned) if (a.person_id === myId && a.course_id === playingCourse.id && a.status !== 'done') run(admin.setStatus(a.id, 'done'))
          }} />
      ) : readingCourse ? (
        <div className="reader">
          <div className="rhead">
            <div><b>{readingCourse.name}</b>
              <small><span className={`ldkind ${readingCourse.kind}`}>{KINDS[readingCourse.kind]}</span> · {readingCourse.minutes} minutes{readingCourse.mandatory ? ' · required of everyone' : ''}{readingCourse.detail ? ` · ${readingCourse.detail}` : ''}</small></div>
            <button className="btn ghost" onClick={() => setReading(null)}>Back to the list</button>
          </div>
          <div className="rbody"><CourseText body={bodyOf(readingCourse)} /></div>
          <div className="rfoot">
            {(() => {
              const a = assigned.find(x => x.person_id === myId && x.course_id === readingCourse.id)
              if (!a) return <p className="tnote">Reading this one out of interest - it is not on your list.</p>
              const st = statusOf(a, today)
              return <>
                <p className="tnote">{st === 'done' ? 'You finished this one.' : `On your list${a.due ? `, to finish by ${a.due}` : ''}.`}</p>
                {st !== 'done' && <button className="btn" onClick={() => run(admin.setStatus(a.id, 'done'))}>Mark it done</button>}
              </>
            })()}
            {quizOf(readingCourse) && (() => {
              const pr = progOf(readingCourse), cl = Object.values(pr.cleared).filter(Boolean).length
              return <button className="btn" onClick={() => { setPlaying(readingCourse.id); setReading(null) }}>{pr.boss ? 'Play it again' : cl ? 'Carry on with the game' : 'Play it as a game'}</button>
            })()}
          </div>
        </div>
      ) : null}

      <div className="tscroll">
        <table className="tsheet">
          <thead><tr><th>Course</th><th>Kind</th><th>Status</th><th>Finish by</th><th>Assigned by</th><th></th></tr></thead>
          <tbody>
            {mine.length ? mine.map(a => {
              const c = course(a.course_id), st = statusOf(a, today)
              return (
                <tr key={a.id}>
                  <td>{c ? <a href="#" onClick={e => { e.preventDefault(); setReading(c.id); setPlaying(null) }}>{c.name}</a> : '(removed)'}{c?.mandatory && <> <span className="flag soft">required</span></>}</td>
                  <td>{c ? <span className={`ldkind ${c.kind}`}>{KINDS[c.kind]}</span> : '-'}</td>
                  <td><span className={`st ${st}`}>{st}</span></td>
                  <td>{a.due ?? '-'}</td>
                  <td>{name(a.assigned_by)}</td>
                  <td>
                    {pid === myId && st !== 'done' && (a.status === 'started'
                      ? <button className="satbtn on" onClick={() => run(admin.setStatus(a.id, 'done'))}>mark done</button>
                      : <button className="satbtn" onClick={() => run(admin.setStatus(a.id, 'started'))}>start</button>)}
                    {lead && <> <button className="satbtn" onClick={() => run(admin.unassign(a.id))}>remove</button></>}
                  </td>
                </tr>
              )
            }) : <tr><td colSpan={6} style={{ color: 'var(--mute)' }}>Nothing assigned yet.</td></tr>}
          </tbody>
        </table>
      </div>

      <h3 className="occh" style={{ marginTop: 20 }}>The catalogue</h3>
      <div className="ldcourses">
        {courses.length ? courses.map(c => {
          const on = assigned.filter(a => a.course_id === c.id), fin = on.filter(a => statusOf(a, today) === 'done').length
          return (
            <div key={c.id} className="ldcard" role="button" tabIndex={0} onClick={() => { setReading(c.id); setPlaying(null) }} onKeyDown={e => { if (e.key === 'Enter') setReading(c.id) }}>
              <b>{c.name}</b>{c.detail && <small>{c.detail}</small>}
              <div className="ldmeta">
                <span className={`ldkind ${c.kind}`}>{KINDS[c.kind]}</span><span>{c.minutes}m</span>
                {c.mandatory && <span className="flag soft">required</span>}
                {quizOf(c) && <span className="gflag">game</span>}
                <span className="sp" /><span>{fin} of {on.length} done</span>
                {lead && <button className="satbtn" onClick={async e => {
                  e.stopPropagation()
                  if (await ask({ title: `Remove "${c.name}"?`, intro: 'It leaves the catalogue, and the assignments to it go with it.', ok: 'Remove', fields: [] })) run(admin.removeCourse(c.id))
                }}>remove</button>}
              </div>
            </div>
          )
        }) : <p className="tnote">No courses yet{lead ? ' - add one to get started.' : '.'}</p>}
      </div>
      <p className="tnote">Supervisors build the catalogue and put people on courses; everyone marks their own progress. <b>Time in training</b> is not self-reported - it is the time actually clocked in the Training status on the floor.</p>
    </div>
  )
}

function NewCourse({ onDone }: { onDone: () => void }) {
  const me = useMe()
  const admin = useLearningAdmin()
  const [f, setF] = useState({ name: '', detail: '', body: '', minutes: 60, kind: 'core' as CourseKind, mandatory: false })
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!f.name.trim()) { toast('Give the course a name.'); return }
    try {
      await admin.addCourse({ name: f.name.trim(), detail: f.detail.trim(), body: f.body.trim(), minutes: Math.max(5, f.minutes || 60), kind: f.kind, mandatory: f.mandatory, created_by: me.person!.id })
      onDone()
    } catch (err) { toast((err as Error).message) }
  }
  return (
    <form className="mcform" onSubmit={submit}>
      <div className="mchead"><b>New course</b><button className="close" type="button" aria-label="Cancel" onClick={onDone}>✕</button></div>
      <div className="mcbody">
        <div className="mccol">
          <label className="tpick"><span>Name</span><input autoFocus value={f.name} onChange={e => setF(s => ({ ...s, name: e.target.value }))} placeholder="What is it called" maxLength={90} /></label>
          <label className="tpick"><span>What it covers</span><input value={f.detail} onChange={e => setF(s => ({ ...s, detail: e.target.value }))} placeholder="Optional" maxLength={180} /></label>
          <label className="tpick"><span>The course itself</span><textarea rows={7} value={f.body} onChange={e => setF(s => ({ ...s, body: e.target.value }))} placeholder="A line starting with ## becomes a heading, one starting with - becomes a bullet." /></label>
        </div>
        <div className="mccol">
          <div className="mcpair">
            <label className="tpick"><span>Length (minutes)</span><input type="number" min={5} max={600} step={5} value={f.minutes} onChange={e => setF(s => ({ ...s, minutes: +e.target.value }))} /></label>
            <label className="tpick"><span>Kind</span><select value={f.kind} onChange={e => setF(s => ({ ...s, kind: e.target.value as CourseKind }))}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          </div>
          <label className="annhol"><input type="checkbox" checked={f.mandatory} onChange={e => setF(s => ({ ...s, mandatory: e.target.checked }))} /><span>Everyone has to do this one</span></label>
        </div>
      </div>
      <div className="mcfoot">
        <p className="tnote" style={{ margin: 0, flex: 1 }}>Courses are the catalogue. Assigning one puts it on somebody&rsquo;s list with a date to finish by.</p>
        <button className="btn" type="submit">Save course</button>
      </div>
    </form>
  )
}

function AssignForm({ courses, assigned, preselect, onDone }: { courses: Course[]; assigned: Assignment[]; preselect: string; onDone: () => void }) {
  const me = useMe()
  const admin = useLearningAdmin()
  const [cid, setCid] = useState(courses[0]?.id ?? '')
  const [due, setDue] = useState(addDays(todayYmd(), 14))
  const [who, setWho] = useState<string[]>(preselect ? [preselect] : [])
  const left = me.people.filter(p => !who.includes(p.id))
  if (!courses.length) return <div className="card muted" style={{ marginBottom: 14 }}>Add a course to the catalogue first.</div>

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!cid || !who.length) { toast('Pick a course and at least one person.'); return }
    const c = courses.find(x => x.id === cid)!
    /* anyone already on this course (and not finished) is skipped */
    const fresh = who.filter(pid => !assigned.some(a => a.person_id === pid && a.course_id === cid && a.status !== 'done'))
    try {
      await admin.assign(fresh.map(pid => ({ person_id: pid, course_id: cid, due: due || null, assigned_by: me.person!.id })))
      for (const pid of fresh) await notify(pid, 'lnd', `You have been put on ${c.name}`, `${c.mandatory ? 'Required. ' : ''}${c.minutes} minutes${due ? `, to finish by ${due}` : ''}.`, '/hr/learning')
      toast(fresh.length ? `Assigned to ${fresh.length} ${fresh.length === 1 ? 'person' : 'people'}` : 'They were already on that one.')
      onDone()
    } catch (err) { toast((err as Error).message) }
  }
  return (
    <form className="mcform" onSubmit={submit}>
      <div className="mchead"><b>Assign a course</b><button className="close" type="button" aria-label="Cancel" onClick={onDone}>✕</button></div>
      <div className="mcbody">
        <div className="mccol">
          <label className="tpick"><span>Course</span><select value={cid} onChange={e => setCid(e.target.value)}>{courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label className="tpick"><span>Finish by</span><input type="date" value={due} onChange={e => setDue(e.target.value)} /></label>
        </div>
        <div className="mccol">
          <label className="tpick"><span>Who</span>
            <select value="" disabled={!left.length} onChange={e => e.target.value && setWho(w => [...w, e.target.value])}>
              <option value="">{left.length ? 'Add someone…' : 'Everyone is on it'}</option>
              {left.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></label>
          <div className="tagpicks">{who.map(id => <span key={id} className="tagpick">{me.everyone.find(p => p.id === id)?.name}<b role="button" aria-label="Remove" onClick={() => setWho(w => w.filter(x => x !== id))}>&times;</b></span>)}</div>
        </div>
      </div>
      <div className="mcfoot">
        <p className="tnote" style={{ margin: 0, flex: 1 }}>Anyone already on this course is skipped.</p>
        <button className="btn" type="submit">Assign</button>
      </div>
    </form>
  )
}
