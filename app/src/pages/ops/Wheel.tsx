// Quasar · designed and built by Haze
import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useMe } from '../../lib/auth'
import { supabase } from '../../lib/supabase'
import { notify, timeKey, useTimeCtx } from '../../data/time'
import { useDeals } from '../../data/sales'
import { SPIN_EVERY, SPIN_TYPES, WHEEL_PRIZES } from '../../domain/constants'
import { reps, spinQualifying, spinsEarned, spinsLeft, towardNextSpin } from '../../domain/sales'
import { whenText } from '../../domain/dates'
import { canFilePay, isSupervisor } from '../../domain/people'
import { ding } from '../../components/Celebrate'
import { toast } from '../../components/Toast'
import '../../styles/ops.css'
import { PageSkeleton } from '../../components/Skeleton'
import { SWITCHES } from '../../domain/switches'

const RING = ['#E03131', '#F08C00', '#F5C518', '#2F9E44', '#0CA678', '#1C7ED6', '#7048E8', '#D6336C']
const inkOn = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  return 0.299 * r + 0.587 * g + 0.114 * b > 165 ? '#141A45' : '#FFFFFF'
}

/* A fairground wheel: eight saturated slices, each clearly different from its neighbours. */
function WheelSvg() {
  const n = WHEEL_PRIZES.length, slice = 360 / n, R = 150, cx = 160, cy = 160
  const pt = (a: number, r: number) => { const rad = (a - 90) * Math.PI / 180; return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)] }
  return (
    <svg viewBox="0 0 320 320" width="100%" height="100%" aria-hidden="true">
      {WHEEL_PRIZES.map((p, i) => {
        const a0 = i * slice, a1 = (i + 1) * slice, [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R), fill = RING[i % RING.length]
        const mid = a0 + slice / 2, [lx, ly] = pt(mid, R * 0.66)
        let rot = mid; if (rot > 90 && rot < 270) rot += 180
        return (
          <g key={p.name}>
            <path d={`M${cx},${cy} L${x0.toFixed(1)},${y0.toFixed(1)} A${R},${R} 0 0,1 ${x1.toFixed(1)},${y1.toFixed(1)} Z`} fill={fill} stroke="#FFFFFF" strokeWidth="2" />
            <text x={lx.toFixed(1)} y={ly.toFixed(1)} transform={`rotate(${rot.toFixed(1)} ${lx.toFixed(1)} ${ly.toFixed(1)})`} textAnchor="middle" dominantBaseline="central"
              fontSize={p.short.length > 4 ? 13 : 21} fontWeight="800" fill={inkOn(fill)}>{p.short}</text>
          </g>
        )
      })}
      <circle cx="160" cy="160" r="152" fill="none" stroke="#C8951C" strokeWidth="9" />
      <circle cx="160" cy="160" r="157" fill="none" stroke="rgba(20,26,69,.18)" strokeWidth="2" />
      <circle cx="160" cy="160" r="147" fill="none" stroke="rgba(255,255,255,.5)" strokeWidth="2" />
      {WHEEL_PRIZES.map((p, i) => { const [sx, sy] = pt(i * slice, 152); return <circle key={p.name} cx={sx.toFixed(1)} cy={sy.toFixed(1)} r="3.2" fill="#FFF3D0" stroke="rgba(120,80,0,.45)" strokeWidth="1" /> })}
      <circle cx="160" cy="160" r="33" fill="#FFFFFF" /><circle cx="160" cy="160" r="33" fill="none" stroke="#C8951C" strokeWidth="3" /><circle cx="160" cy="160" r="11" fill="#C8951C" />
    </svg>
  )
}

/* Operations › Wheel: every five OB or Fish closes earns a spin. A rep can only spin their
   own; supervisors and payroll can look at anyone's. The server draws the prize. */
export function Wheel() {
  const me = useMe()
  const qc = useQueryClient()
  const { ctx } = useTimeCtx()
  const deals = useDeals().data
  const [viewing, setViewing] = useState<string | null>(null)
  const [angle, setAngle] = useState(0)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')
  const options = useMemo(() => reps(me.people), [me.people])
  if (!ctx || !deals || !me.person) return <PageSkeleton />

  const pid = me.person.id
  const who = me.can.full ? (viewing ?? options[0]?.id ?? pid) : pid
  const mine = who === pid
  const left = spinsLeft(deals, ctx.spins, who), earned = spinsEarned(deals, who), nx = towardNextSpin(deals, who), q = spinQualifying(deals, who)
  const nm = me.everyone.find(p => p.id === who)?.name ?? who
  const won = ctx.spins.filter(s => s.person_id === who).sort((a, b) => b.created_at.localeCompare(a.created_at))

  async function spin() {
    if (busy || !mine || !left || !SWITCHES.wheel) return
    setBusy(true); setResult('')
    const { data, error } = await supabase.rpc('spin')
    if (error) { toast(error.message); setBusy(false); return }
    const prize = data as string
    const n = WHEEL_PRIZES.length, slice = 360 / n, pick = WHEEL_PRIZES.findIndex(p => p.name === prize)
    /* land the middle of the winning slice under the pointer: turn by the difference to the
       target, or the pointer drifts off the prize it announced */
    const want = (360 - (pick * slice + slice / 2)) % 360
    const atNow = ((angle % 360) + 360) % 360
    setAngle(a => a + 360 * 5 + (((want - atNow) % 360) + 360) % 360)
    ding(6)
    setTimeout(async () => {
      setResult(prize); setBusy(false)
      qc.invalidateQueries({ queryKey: timeKey })
      const leads = me.people.filter(p => isSupervisor(me.people, p.id) || canFilePay(me.people, p.id))
      for (const l of leads) await notify(l.id, 'wheel', `${me.person!.name} won ${prize}`, `On the wheel, earned from ${SPIN_TYPES.join(' and ')} closes.`, '/ops/wheel')
    }, 4300)
  }

  return (
    <div className="page wide">
      <div className="tbar">
        <div className="tdayhead">
          <b>{mine ? (left ? (left === 1 ? 'You have a spin' : `You have ${left} spins`) : 'No spins left') : `${nm} ${left === 1 ? 'has a spin' : `has ${left} spins`}`}</b>
          <small>{q} {SPIN_TYPES.join(' or ')} closed{left ? '' : ` - ${nx.need} more earns another spin`}{mine ? '' : ` - only ${nm} can spin it`}</small>
        </div>
        {me.can.full && (
          <label className="tpick"><span>Whose wheel</span>
            <select value={who} onChange={e => setViewing(e.target.value)}>
              {!options.some(o => o.id === pid) && <option value={pid}>{me.person.name}</option>}
              {options.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></label>
        )}
        <div className="tchips">
          <span className={`chip${left ? ' good' : ''}`}>Spins left <b>{left}</b></span>
          <span className="chip">Earned <b>{earned}</b></span>
          <span className="chip">Toward next <b>{nx.got} of {SPIN_EVERY}</b></span>
        </div>
      </div>
      <div className="whgrid">
        <div className="whstage">
          <div className="whpointer" />
          <div className="whwheel" style={{ transform: `rotate(${angle}deg)` }}><WheelSvg /></div>
          <button className="btn whspin" disabled={!left || busy || !mine} onClick={spin}>{!mine ? 'Theirs to spin' : left ? 'Spin' : 'Nothing to spin'}</button>
          <p className="whresult">{result && <>You won <b>{result}</b></>}</p>
        </div>
        <div className="whside">
          <h3>{mine ? 'What you have won' : `What ${nm} has won`}</h3>
          {won.length ? won.map(s => <div key={s.id} className="whrow"><b>{s.prize}</b><time>{whenText(s.created_at, ctx.now)}</time></div>)
            : <p className="tnote">{mine ? 'Nothing yet. Land one and it lists here.' : 'Nothing won yet.'}</p>}
          <p className="tnote">Cash is paid with that month&rsquo;s wages. Break minutes come off the unpaid break on a later shift, so the time is paid.</p>
        </div>
      </div>
    </div>
  )
}
