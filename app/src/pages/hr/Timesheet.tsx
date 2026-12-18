// Quasar · designed and built by Haze
import { useState } from 'react'
import { useMe } from '../../lib/auth'
import { useClockRange, useTimeAdmin, useTimeCtx, withDays } from '../../data/time'
import { BREAK_ALLOWANCE, leaveType } from '../../domain/constants'
import { DAYNAME, daysInMonth, dur, pad2, periodOf, todayYmd } from '../../domain/dates'
import { breakCreditMap, dayCalc, expectedDayMin, lateBy, serviceYears, shiftOf, shiftSpanMin, type TimeCtx } from '../../domain/time'
import { PersonPick } from '../../components/PersonPick'
import { toast } from '../../components/Toast'
import '../../styles/ops.css'
import { PageSkeleton } from '../../components/Skeleton'

/* HR › Timesheet: the month, with worked time, overtime and the rate it is paid at. A rep's
   punches are read-only to them; correcting one is a supervisor's job. */
export function Timesheet() {
  const me = useMe()
  const base = useTimeCtx()
  const [pid, setPid] = useState(me.person?.id ?? '')
  const [month, setMonth] = useState(periodOf(todayYmd()))
  const [y, m] = month.split('-').map(Number)
  const from = `${month}-01`, to = `${month}-${pad2(daysInMonth(y, m - 1))}`
  const range = useClockRange(pid, from, to)
  if (!base.ctx || range.isLoading) return <PageSkeleton />
  const ctx = withDays(base.ctx, range.data)
  return <Sheet ctx={ctx} pid={pid} setPid={setPid} month={month} setMonth={setMonth} y={y} m={m - 1} canEdit={me.can.full} />
}

function Sheet({ ctx, pid, setPid, month, setMonth, y, m, canEdit }: { ctx: TimeCtx; pid: string; setPid: (s: string) => void; month: string; setMonth: (s: string) => void; y: number; m: number; canEdit: boolean }) {
  const admin = useTimeAdmin()
  const person = ctx.people.find(p => p.id === pid)
  const credits = breakCreditMap(ctx, pid)
  const save = (day: string, patch: Parameters<typeof admin.correct>[2]) => admin.correct(pid, day, patch).catch(e => toast((e as Error).message))

  let tWorked = 0, tReg = 0, ot125 = 0, ot150 = 0, worked = 0
  const rows = Array.from({ length: daysInMonth(y, m) }, (_, i) => {
    const ds = `${month}-${pad2(i + 1)}`
    const c = dayCalc(ctx, pid, ds, credits)
    const dow = new Date(y, m, i + 1).getDay()
    if (c.worked) { tWorked += c.worked; tReg += c.regular; worked++; if (c.rest || c.holiday) ot150 += c.ot; else ot125 += c.ot }
    const late = lateBy(ctx, pid, ds)
    const sat = ctx.saturdays.has(`${pid}|${ds}`)
    const rate = c.worked ? (c.rest || c.holiday ? '150%' : c.ot ? '125% on OT' : '100%') : '-'
    return (
      <tr key={ds} className={c.rest ? 'rest' : c.holiday ? 'hol' : dow === 6 ? 'sat' : ''}>
        <td>{i + 1}</td>
        <td>{DAYNAME[dow].slice(0, 3)}{dow === 6 && (canEdit
          ? <> <button className={`satbtn${sat ? ' on' : ''}`} aria-pressed={sat} aria-label={`Saturday ${ds}: ${sat ? 'assigned' : 'not assigned'}`} onClick={() => admin.toggleSaturday(pid, ds, !sat).catch(e => toast(e.message))}>{sat ? 'assigned' : 'assign'}</button></>
          : sat && <> <span className="satbtn on">assigned</span></>)}</td>
        {canEdit ? <>
          <td><input className="cell" type="time" aria-label={`Clock in, ${DAYNAME[dow]} ${ds}`} defaultValue={c.clock_in} key={`i${ds}${c.clock_in}`} onBlur={e => e.target.value !== c.clock_in && save(ds, { clock_in: e.target.value || null })} /></td>
          <td><input className="cell" type="time" aria-label={`Clock out, ${DAYNAME[dow]} ${ds}`} defaultValue={c.clock_out} key={`o${ds}${c.clock_out}`} onBlur={e => e.target.value !== c.clock_out && save(ds, { clock_out: e.target.value || null })} /></td>
        </> : <>
          <td className="ro">{c.clock_in || '—'}</td><td className="ro">{c.clock_out || '—'}</td>
        </>}
        <td className="num">
          {canEdit && c.taken === null
            ? <input className="cell brk" type="number" aria-label={`Break minutes, ${DAYNAME[dow]} ${ds}`} min={0} max={240} step={5} defaultValue={c.brk} key={`b${ds}${c.brk}`} onBlur={e => +e.target.value !== c.brk && save(ds, { manual_break: Math.max(0, +e.target.value || 0) })} />
            : <span className="ro">{c.brk}m</span>}
          {c.brkCredit > 0 && <span className="brkwon" title="Won on the wheel">-{c.brkCredit}</span>}
          {c.overBreak > 0 && <span className="brkover" title={`Over the ${BREAK_ALLOWANCE} minute allowance`}>+{c.overBreak}</span>}
        </td>
        <td className="num">{dur(c.worked)}</td>
        <td className="num">{c.regular ? dur(c.regular) : '-'}</td>
        <td className="num">{c.ot ? dur(c.ot) : '-'}</td>
        <td>{rate}</td>
        <td>
          {late > 0 && <span className="lateflag">{dur(late)} late - {ctx.settings.late_penalty}h off leave</span>}{' '}
          {c.overBreak > 0 && <span className="flag">{c.overBreak}m over on breaks</span>}{' '}
          {c.holiday && <span className="flag soft">{c.holiday}</span>}{' '}
          {c.leave && <span className="flag soft">{leaveType(c.leave.type)?.name} leave</span>}{' '}
          {c.flags.map(f => <span key={f.t} className={`flag${f.hard ? '' : ' soft'}`}>{f.t} - {f.cite}</span>)}
        </td>
      </tr>
    )
  })
  const sats = [...ctx.saturdays].filter(k => k.startsWith(`${pid}|${month}`)).length
  const yrs = serviceYears(person)
  const sh = shiftOf(ctx, pid)

  return (
    <div className="page wide">
      <div className="tbar">
        <div className="tdayhead"><b>Timesheet</b><small>{person?.name}, {month}</small></div>
        <PersonPick value={pid} onChange={setPid} />
        <label className="tpick"><span>Month</span><input type="month" value={month} onChange={e => e.target.value && setMonth(e.target.value)} /></label>
        <div className="tchips">
          <span className="chip">Worked <b>{dur(tWorked)}</b></span>
          <span className={`chip${ot125 + ot150 ? ' warn' : ''}`}>Overtime <b>{dur(ot125 + ot150)}</b></span>
          <span className={`chip${sats === 2 ? ' good' : ' warn'}`}>Saturdays <b>{sats} of 2</b></span>
          {yrs != null && <span className="chip">Service <b>{yrs}y</b></span>}
        </div>
      </div>
      <div className="tscroll">
        <table className="tsheet">
          <thead><tr><th>Date</th><th>Day</th><th>In</th><th>Out</th><th className="num">Break</th><th className="num">Worked</th><th className="num">Regular</th><th className="num">Overtime</th><th>Rate</th><th>Notes</th></tr></thead>
          <tbody>{rows}</tbody>
          <tfoot><tr>
            <td colSpan={5}>Total - {worked} days worked</td>
            <td className="num">{dur(tWorked)}</td><td className="num">{dur(tReg)}</td><td className="num">{dur(ot125 + ot150)}</td>
            <td colSpan={2}>{[ot125 ? `${dur(ot125)} at 125%` : '', ot150 ? `${dur(ot150)} at 150%` : ''].filter(Boolean).join(' | ') || 'no overtime'}</td>
          </tr></tfoot>
        </table>
      </div>
      <p className="tnote">{canEdit ? 'You can correct a punch here; the rep who owns it cannot. ' : 'Your punches are read-only. If one is wrong, ask a supervisor to correct it. '}
        A shift is {shiftSpanMin(sh) / 60} hours on site less {BREAK_ALLOWANCE} minutes of breaks, so a full day is {dur(expectedDayMin(ctx, pid))} worked - inside the 8 hours Art. 56(A) allows; the same article caps the week at 48 hours. Art. 56(B) caps a day at 11 hours including rest. Overtime is paid at no less than 125% and requires the employee&rsquo;s agreement (Art. 59(A)); hours on the weekly holiday, a religious feast or a public holiday are paid at no less than 150% (Art. 59(B)). Sunday is set as the weekly holiday under Art. 60(A), which allows a day other than Friday where the nature of the work requires it. Saturdays count only once a supervisor assigns them.</p>
    </div>
  )
}
