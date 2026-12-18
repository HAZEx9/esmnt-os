// Quasar · designed and built by Haze
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useMe } from '../../lib/auth'
import { useConduct, useConductAdmin, type SuspensionRow } from '../../data/conduct'
import { notify, notifyMany } from '../../data/notices'
import { COMM_CAP, COMM_DOCK_EACH, SUSP_MAX_MONTH, WARN_LIMIT, WARN_WINDOW_M } from '../../domain/constants'
import { eachDate, todayYmd } from '../../domain/dates'
import { pct } from '../../domain/money'
import { strikeCount, warningLive } from '../../domain/sales'
import { isSupervisor } from '../../domain/people'
import { LEVELS, levelFor, VIOLATIONS } from '../../domain/hrdocs'
import { PersonPick } from '../../components/PersonPick'
import { ask } from '../../components/Ask'
import { toast } from '../../components/Toast'
import '../../styles/ops.css'
import '../../styles/notices.css'
import { PageSkeleton } from '../../components/Skeleton'

const spanDays = (from: string, to: string) => { let n = 0; eachDate(from, to, () => n++); return n }
/** days already suspended in the calendar month a date falls in */
function suspDaysInMonth(list: SuspensionRow[], pid: string, day: string) {
  let n = 0
  for (const s of list) if (s.person_id === pid) eachDate(s.from_date, s.to_date, d => { if (d.slice(0, 7) === day.slice(0, 7)) n++ })
  return n
}

/* HR › Conduct: warnings and suspensions. A documented verbal warning is a record and
   affects nothing; written warnings count towards dismissal and dock commission. */
/** HR › Conduct, or one person's conduct on their staff file (`fixed` is their id: no person picker) */
export function Conduct({ fixed }: { fixed?: string } = {}) {
  const me = useMe()
  const q = useConduct()
  const admin = useConductAdmin()
  const nav = useNavigate()
  const [picked, setPid] = useState(me.person?.id ?? '')
  const pid = fixed ?? picked
  if (!q.data || !me.person) return <PageSkeleton />

  const { warnings, suspensions } = q.data
  const now = new Date(), today = todayYmd(now)
  const sup = me.can.supervise
  const person = me.everyone.find(p => p.id === pid)
  const name = (id: string | null) => me.everyone.find(p => p.id === id)?.name ?? '—'
  const n = strikeCount(warnings, pid, now)
  const nv = warnings.filter(w => w.person_id === pid && w.kind === 'verbal' && warningLive(w, now)).length
  const susp = suspensions.find(s => s.person_id === pid && today >= s.from_date && today <= s.to_date)
  const who = me.person.name

  async function issue(kind: 'verbal' | 'written') {
    if (!person) return
    if (pid === me.person!.id) { toast('You cannot warn yourself.'); return }
    const written = kind === 'written'
    /* the Ministry form's details: a warning must follow a hearing, within 15 days of the violation */
    const v = await ask({ title: `${written ? 'Written warning' : 'Written notice (verbal warning)'} for ${person.name}`, ok: 'Continue',
      intro: written ? `They have ${n} live written warning${n === 1 ? '' : 's'}, so this would be ${levelFor(n)}.` : 'Recorded as تنبيه خطي: on file, but it does not count towards dismissal.',
      fields: [
        ...(written ? [{ name: 'level', label: 'Warning type', type: 'select' as const, value: levelFor(n), options: LEVELS.slice(1).map(t => ({ value: t, label: t })) }] : []),
        { name: 'category', label: 'Violation', type: 'select', options: VIOLATIONS.map(t => ({ value: t, label: t })) },
        { name: 'violation_day', label: 'Date of the violation', type: 'date', value: today, max: today, required: true, pair: true },
        { name: 'hearing_day', label: 'Heard on', type: 'date', max: today, required: true, pair: true },
        { name: 'clause', label: 'Clause in the internal regulations', placeholder: 'Optional' },
        { name: 'reason', label: 'What happened (Arabic, two lines at most)', type: 'textarea', required: true },
      ],
      validate: v => {
        if (v.violation_day > today || v.hearing_day > today) return 'Those dates are in the future.'
        const late = Math.round((new Date(today).getTime() - new Date(v.violation_day).getTime()) / 864e5)
        if (late > 15) return `The violation was ${late} days ago. A warning must be issued within 15 days of it.`
        if (v.hearing_day < v.violation_day) return 'The hearing is dated before the violation.'
        return ''
      },
    })
    if (!v) return
    const ok = await ask({
      title: 'Record it?', ok: 'Record warning', fields: [],
      intro: `Art. 48(A) requires ${person.name} be given the chance to answer this before it is imposed, and they may object to the labour inspector within a week.\n\n` +
        (written ? `This is written warning ${n + 1} of ${WARN_LIMIT}, and it docks ${pct(COMM_DOCK_EACH)} of their commission while it stands - taking the total deduction to ${pct(Math.min(COMM_CAP, (n + 1) * COMM_DOCK_EACH))}, against a cap of ${pct(COMM_CAP)}.`
          : `A documented verbal warning goes on file but does not count towards the ${WARN_LIMIT} written warnings, and does not touch pay.`),
    })
    if (!ok) return
    try {
      const id = crypto.randomUUID()
      await admin.warn({ id, person_id: pid, kind, level: written ? v.level : LEVELS[0], category: v.category, violation_day: v.violation_day,
        hearing_day: v.hearing_day, clause: v.clause, reason: v.reason, issued_by: me.person!.id })
      if (me.can.full && await ask({ title: 'Print the warning form?', ok: 'Open the form', fields: [],
        intro: `The one-page warning opens filled in from ${person.name}'s file, ready to print, sign and keep on file.` })) nav(`/hr/documents?p=${pid}&kind=warning&w=${id}`)
      if (written) {
        await notify(pid, 'warning', `Written warning ${n + 1} of ${WARN_LIMIT}`, `${v.reason} - issued by ${who}. You may object to the labour inspector within a week (Art. 48(A)).`, '/hr/conduct')
        if (n + 1 >= WARN_LIMIT) await notifyMany(me.people.filter(p => isSupervisor(me.people, p.id)).map(p => p.id), 'warning', `${person.name} has reached ${WARN_LIMIT} written warnings`, 'Grounds for dismissal without notice under Art. 28(D).', '/hr/conduct')
      } else {
        await notify(pid, 'warning', 'Verbal warning recorded', `${v.reason} - noted by ${who}. It does not count towards the ${WARN_LIMIT} written warnings and does not affect your pay.`, '/hr/conduct')
      }
    } catch (e) { toast((e as Error).message) }
  }

  async function suspend() {
    if (!person) return
    if (pid === me.person!.id) { toast('You cannot suspend yourself.'); return }
    const v = await ask({
      title: `Suspend ${person.name}`, intro: `Unpaid, at most ${SUSP_MAX_MONTH} days in a month (Art. 48(A)).`, ok: 'Continue',
      fields: [
        { name: 'from', label: 'First day', type: 'date', value: today, required: true, pair: true },
        { name: 'to', label: 'Last day', type: 'date', value: today, required: true, pair: true },
        { name: 'reason', label: 'Reason', type: 'textarea', required: true },
      ],
      validate: v => {
        if (!v.from || !v.to || v.to < v.from) return 'Those dates do not look right.'
        const d = spanDays(v.from, v.to), had = suspDaysInMonth(suspensions, pid, v.from)
        if (had + d > SUSP_MAX_MONTH) return `Over the limit in Art. 48(A): a temporary dismissal may not exceed ${SUSP_MAX_MONTH} days in a month. ${person.name} already has ${had} day${had === 1 ? '' : 's'} in ${v.from.slice(0, 7)}, and this adds ${d}.`
        return ''
      },
    })
    if (!v) return
    const d = spanDays(v.from, v.to)
    if (!await ask({ title: 'Suspend?', ok: 'Suspend', fields: [], intro: `Art. 48(A) requires ${person.name} be heard before this is imposed, and they may object to the labour inspector within a week.\n\nSuspend for ${d} day${d === 1 ? '' : 's'}, unpaid?` })) return
    try {
      await admin.suspend({ person_id: pid, from_date: v.from, to_date: v.to, reason: v.reason, imposed_by: me.person!.id })
      await notify(pid, 'suspension', `Suspended ${v.from} to ${v.to}`, `${v.reason} - ${d} day${d === 1 ? '' : 's'} unpaid, imposed by ${who}. You may object to the labour inspector within a week (Art. 48(A)).`, '/hr/conduct')
    } catch (e) { toast((e as Error).message) }
  }

  const ws = warnings.filter(w => w.person_id === pid).sort((a, b) => b.day.localeCompare(a.day))
  const ss = suspensions.filter(s => s.person_id === pid).sort((a, b) => b.from_date.localeCompare(a.from_date))

  return (
    <div className={fixed ? 'conductin' : 'page wide'}>
      <div className="tbar">
        {!fixed && <div className="tdayhead"><b>Conduct</b><small>{person?.name}</small></div>}
        {!fixed && <PersonPick value={pid} onChange={setPid} />}
        {sup && <>
          <button className="btn ghost" onClick={() => issue('verbal')}>Verbal warning</button>
          <button className="btn" onClick={() => issue('written')}>Written warning</button>
          <button className="btn ghost" onClick={suspend}>Suspend</button>
        </>}
        <div className="tchips">
          <span className={`chip${n ? (n >= WARN_LIMIT ? ' bad' : ' warn') : ' good'}`}>Written <span className="strike">{Array.from({ length: WARN_LIMIT }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</span> <b>{n} of {WARN_LIMIT}</b></span>
          {nv > 0 && <span className="chip">Verbal <b>{nv}</b></span>}
          <span className="chip">Suspended this month <b>{suspDaysInMonth(suspensions, pid, today)} of {SUSP_MAX_MONTH}</b></span>
          {susp && <span className="chip bad">Suspended <b>to {susp.to_date}</b></span>}
        </div>
      </div>
      {n >= WARN_LIMIT && (
        <div className="tapprove">
          <h3>{person?.name} has reached {WARN_LIMIT} written warnings</h3>
          <div className="qrow"><span className="qwho"><b>Grounds for dismissal without notice</b><small>Art. 28(D) allows this where the bylaw was broken in spite of two written notifications. The third is on file. This is a flag, not an action - nothing is terminated by the app.</small></span>
            {me.can.full && <button className="btn ghost" onClick={() => nav(`/hr/documents?p=${pid}&kind=termination`)}>Termination letter</button>}</div>
        </div>
      )}
      <div className="tscroll">
        <table className="tsheet">
          <thead><tr><th>Kind</th><th>When</th><th>Status</th><th>Type and reason</th><th>Issued by</th><th></th></tr></thead>
          <tbody>
            {ws.map(w => {
              const live = warningLive(w, now)
              return (
                <tr key={w.id}>
                  <td>{w.kind === 'verbal' ? 'Verbal warning' : 'Written warning'}</td><td>{w.day}</td>
                  <td><span className={`st ${live ? 'pending' : 'expired'}`}>{live ? 'live' : 'aged out'}</span></td>
                  <td style={{ whiteSpace: 'normal' }}>{(w.level || w.category) && <b dir="rtl">{[w.level, w.category].filter(Boolean).join(' · ')}: </b>}{w.reason}</td><td>{name(w.issued_by)}</td>
                  <td>
                    {me.can.full && <button className="satbtn" onClick={() => nav(`/hr/documents?p=${pid}&kind=warning&w=${w.id}`)}>print</button>}
                    {sup && <button className="satbtn" onClick={() => admin.removeWarning(w.id).catch(e => toast(e.message))}>remove</button>}
                  </td>
                </tr>
              )
            })}
            {ss.map(s => {
              const d = spanDays(s.from_date, s.to_date), over = today > s.to_date
              return (
                <tr key={s.id}>
                  <td>Suspension</td><td>{s.from_date} to {s.to_date}</td>
                  <td><span className={`st ${over ? 'expired' : 'suspended'}`}>{over ? 'served' : 'suspended'}</span></td>
                  <td style={{ whiteSpace: 'normal' }}>{s.reason} - {d} day{d === 1 ? '' : 's'}, unpaid</td><td>{name(s.imposed_by)}</td>
                  <td>{sup && <button className="satbtn" onClick={() => admin.removeSuspension(s.id).catch(e => toast(e.message))}>remove</button>}</td>
                </tr>
              )
            })}
            {!ws.length && !ss.length && <tr><td colSpan={6} style={{ color: 'var(--mute)' }}>Nothing on file. {person?.name} has a clean record.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="tnote">
        <b>A documented verbal warning</b> is a record of the conversation. It goes on file, ages out with everything else, and affects nothing - not the count towards dismissal, not pay.<br />
        <b>A written warning</b> counts. Three live ones are grounds for dismissal without notice under Art. 28(D), which turns on the employee having been notified twice in writing before the breach that ends it, and each one docks {pct(COMM_DOCK_EACH)} of commission while it stands - a deduction capped at {pct(COMM_CAP)} however many are live, so at least {pct(1 - COMM_CAP)} is always paid.<br />
        <b>Suspension</b> is a temporary dismissal. Art. 48(A) caps it at {SUSP_MAX_MONTH} days in a month, requires the employee be heard first, and gives them a week to object to the labour inspector. Suspended days come off the roster, so they do not read as time not worked and do not reduce basic pay.<br />
        Warnings age out after {WARN_WINDOW_M} months. <b>Conduct reaches commission and nothing else</b> - basic pay, overtime and leave are untouched by it.
      </p>
    </div>
  )
}
