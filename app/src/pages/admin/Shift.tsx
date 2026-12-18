// Quasar · designed and built by Haze
import { useEffect, useState, type InputHTMLAttributes } from 'react'
import { useMe } from '../../lib/auth'
import { useShifts } from '../../data/people'
import { useSettings, useSettingsAdmin } from '../../data/settings'
import { shiftSpanMin } from '../../domain/time'
import { toast } from '../../components/Toast'
import '../../styles/admin.css'
import { PageSkeleton } from '../../components/Skeleton'

const oops = (e: Error) => toast(e.message)

/* Admin › Shift: the company-wide rules - shift times, the grace period, the lateness
   penalty and the dollar rate. Each change is saved when you leave the field. */
export function Shift() {
  const me = useMe()
  const shifts = useShifts().data ?? []
  const s = useSettings().data
  const admin = useSettingsAdmin()
  if (!s) return <PageSkeleton />
  return (
    <div className="page settings">
      <div className="page-head"><div><h1>Shift</h1><p>Shift times, lateness and the dollar rate. These apply to everyone.</p></div></div>
      <div className="setcard">
        <strong>Shifts</strong>
        <p>Each runs nine hours and crosses midnight. People are put on a shift in HR.</p>
        {shifts.map(sh => {
          const n = me.people.filter(p => (p.shift_id ?? shifts[0]?.id) === sh.id).length
          return (
            <div key={sh.id} className="shiftrow">
              <div>
                <Field className="setinput wide" value={sh.name} onSave={v => v.trim() && admin.setShift(sh.id, { name: v.trim() }).catch(oops)} aria-label="Shift name" />
                <p>{n} {n === 1 ? 'person' : 'people'} · {shiftSpanMin(sh) / 60}h span</p>
              </div>
              <span className="shiftpair">
                <Field type="time" className="setinput" value={sh.start_time} onSave={v => v && admin.setShift(sh.id, { start_time: v }).catch(oops)} aria-label={`${sh.name} start`} />
                <Field type="time" className="setinput" value={sh.end_time} onSave={v => v && admin.setShift(sh.id, { end_time: v }).catch(oops)} aria-label={`${sh.name} end`} />
              </span>
            </div>
          )
        })}
      </div>
      <div className="setrow">
        <div><strong>Grace period</strong><p>Minutes after the shift start before an arrival counts as late.</p></div>
        <Field type="number" min="0" max="120" step="5" className="setinput" value={String(s.grace_min)}
          onSave={v => admin.set({ grace_min: Math.max(0, Math.round(+v || 0)) }).catch(oops)} aria-label="Grace period in minutes" />
      </div>
      <div className="setrow">
        <div><strong>Dollar rate</strong><p>Dinars to one dollar, used only where commission and payroll are shown as one figure.</p></div>
        <Field type="number" min="0.1" max="10" step="0.001" className="setinput" value={String(s.fx_jod_per_usd)}
          onSave={v => admin.set({ fx_jod_per_usd: Math.max(0.001, +v || 0.709) }).catch(oops)} aria-label="Dinars per dollar" />
      </div>
      <div className="setrow">
        <div><strong>Lateness penalty</strong><p>Hours taken off the annual leave balance for each late arrival. Set to 0 to switch it off.</p></div>
        <Field type="number" min="0" max="8" step="0.5" className="setinput" value={String(s.late_penalty)}
          onSave={v => admin.set({ late_penalty: Math.max(0, +v || 0) }).catch(oops)} aria-label="Lateness penalty in hours" />
      </div>
      <div className="setcard">
        <strong>Before you rely on the penalty</strong>
        <p>Taking annual leave for lateness is a house rule, not something the Labour Law provides for. Art. 48 lets an
          employer penalise only contraventions set out in the penalties list approved by the Ministry, caps fines at three
          days’ wage in a month, requires the employee be heard first and gives them a week to object to the labour
          inspector. Art. 64 also makes any agreement by which an employee gives up annual leave, or part of it, invalid.
          Worth checking with your lawyer before this is applied to real pay.</p>
      </div>
    </div>
  )
}

/* an input that writes when you leave it (or press Enter), not on every keystroke */
function Field({ value, onSave, ...rest }: { value: string; onSave: (v: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return <input {...rest} value={v} onChange={e => setV(e.target.value)}
    onBlur={() => { if (v !== value) onSave(v) }}
    onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
}
