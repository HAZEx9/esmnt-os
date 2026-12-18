// Quasar · designed and built by Haze
import { useState } from 'react'
import { useMe } from '../../lib/auth'
import { useClockRange, useTimeAdmin, useTimeCtx, withDays } from '../../data/time'
import { JLL, LEAVE_TYPES, leaveType } from '../../domain/constants'
import { todayYmd } from '../../domain/dates'
import { annualEntitlement, countableLeaveDays, latePenaltyDays, lateDays, leaveUsed, pendingFor, serviceYears, type Leave as LeaveRow, type TimeCtx } from '../../domain/time'
import { PersonPick } from '../../components/PersonPick'
import { ask } from '../../components/Ask'
import { toast } from '../../components/Toast'
import '../../styles/ops.css'
import '../../styles/notices.css'
import { PageSkeleton } from '../../components/Skeleton'

const confirm = async (title: string, intro: string, ok = 'Record it anyway') => !!(await ask({ title, intro, ok, fields: [] }))

/* HR › Leave: balances under the Labour Law, requests, and the approval queue. Leave only
   counts against a balance once a supervisor approves it. */
export function Leave() {
  const me = useMe()
  const base = useTimeCtx()
  const [pid, setPid] = useState(me.person?.id ?? '')
  const [year, setYear] = useState(new Date().getFullYear())
  const range = useClockRange(pid, `${year}-01-01`, `${year}-12-31`)
  if (!base.ctx || range.isLoading) return <PageSkeleton />
  return <LeaveView ctx={withDays(base.ctx, range.data)} pid={pid} setPid={setPid} year={year} setYear={setYear} />
}

function LeaveView({ ctx, pid, setPid, year, setYear }: { ctx: TimeCtx; pid: string; setPid: (s: string) => void; year: number; setYear: (n: number) => void }) {
  const me = useMe()
  const admin = useTimeAdmin()
  const person = ctx.people.find(p => p.id === pid)
  const myId = me.person!.id
  const sup = me.can.supervise

  const ent = annualEntitlement(person, year)
  const usedAnnual = leaveUsed(ctx, pid, 'annual', year), pendAnnual = leaveUsed(ctx, pid, 'annual', year, 'pending')
  const pen = latePenaltyDays(ctx, pid, year), lates = lateDays(ctx, pid, year)
  const left = Math.round((ent.days - usedAnnual - pen.days) * 100) / 100
  const yrs = serviceYears(person)
  const cards = [
    { name: 'Annual', big: `${left} / ${ent.days}`, cite: 'Art. 61(A)',
      sub: `${usedAnnual} days taken${pendAnnual ? `, ${pendAnnual} awaiting approval` : ''}${pen.hours ? `, ${pen.hours}h lost to ${lates.length} late arrival${lates.length === 1 ? '' : 's'}` : ''}. ${ent.note}` },
    { name: 'Sick', big: `${JLL.SICK - leaveUsed(ctx, pid, 'sick', year)} / ${JLL.SICK}`, cite: 'Art. 65', sub: 'Renewable by a further 14 days: full pay in hospital, half pay on a medical committee report.' },
    { name: 'Paternity', big: `${JLL.PATERNITY - leaveUsed(ctx, pid, 'paternity', year)} / ${JLL.PATERNITY}`, cite: 'Art. 66, 2019 amendment', sub: 'Paid, on the birth of a child.' },
    { name: 'Maternity', big: `${JLL.MATERNITY_W} weeks`, cite: 'Art. 70 and 71', sub: `Full pay, of which at least ${JLL.MATERNITY_POST} weeks fall after delivery. A paid nursing hour each day for the following year.` },
    { name: 'Pilgrimage', big: `${JLL.PILGRIMAGE} days`, cite: 'Art. 66(A)(2)', sub: `Paid, once in service, after five successive years.${yrs != null && yrs < 5 ? ' Not yet eligible.' : ''}` },
  ]
  const rows = ctx.leave.filter(L => L.person_id === pid && L.from_date.slice(0, 4) === String(year)).sort((a, b) => a.from_date.localeCompare(b.from_date))
  const queue = sup ? pendingFor(ctx, myId, sup) : []
  const name = (id: string) => ctx.people.find(p => p.id === id)?.name ?? id

  async function request() {
    /* a rep can only request for themselves; a supervisor may file for whoever is selected */
    const forId = sup ? pid : myId
    const forP = ctx.people.find(p => p.id === forId)
    const forSelf = forId === myId
    const v = await ask({
      title: forSelf ? 'Request leave' : `Leave for ${forP?.name}`,
      ok: sup && !forSelf ? 'Book leave' : 'Submit request',
      fields: [
        { name: 'type', label: 'Leave type', type: 'select', required: true, options: LEAVE_TYPES.map(t => ({ value: t.id, label: t.name })) },
        { name: 'from', label: 'First day', type: 'date', value: todayYmd(), required: true, pair: true },
        { name: 'to', label: 'Last day', type: 'date', value: todayYmd(), required: true, pair: true },
        { name: 'note', label: 'Note', type: 'textarea' },
      ],
      validate: v => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v.from) || !/^\d{4}-\d{2}-\d{2}$/.test(v.to) || v.to < v.from) return 'Those dates do not look right.'
        if (countableLeaveDays(ctx, v.from, v.to) === 0) return 'That range is entirely weekly holidays or public holidays, so there is nothing to deduct (Art. 61(A)).'
        return ''
      },
    })
    if (!v) return
    const t = leaveType(v.type)!, days = countableLeaveDays(ctx, v.from, v.to), y = +v.from.slice(0, 4)
    /* Art. 62: a split annual leave may not be taken in parts of under two days */
    if (t.id === 'annual' && days < JLL.LEAVE_PART &&
      !await confirm('Shorter than Art. 62 allows', `Art. 62 says a part of a split annual leave may not be less than two days. This one is ${days}. Record it anyway?`)) return
    if (t.id === 'annual') {
      const e = annualEntitlement(forP, y), used = leaveUsed(ctx, forId, 'annual', y) + leaveUsed(ctx, forId, 'annual', y, 'pending')
      if (used + days > e.days && !await confirm('Over the entitlement', `This puts annual leave at ${used + days} days against an entitlement of ${e.days} (Art. 61(A)). Record it anyway?`)) return
    }
    if (t.id === 'pilgrimage') {
      const ys = serviceYears(forP)
      if (ys != null && ys < 5 && !await confirm('Not yet eligible', `Art. 66(A)(2) requires five successive years of service; ${forP?.name} has ${ys}. Record it anyway?`)) return
    }
    /* requests start pending; a supervisor filing for someone else books it approved, but
       never approves their own - that still goes to their manager */
    const status = sup && !forSelf ? 'approved' : 'pending'
    try {
      await admin.requestLeave({ person_id: forId, type: t.id, from_date: v.from, to_date: v.to, days, note: v.note, status })
      const { notifyMany } = await import('../../data/notices')
      if (status === 'pending') {
        const approvers = forP?.manager_id ? [forP.manager_id] : ctx.people.filter(p => p.id !== forId && (p.owner || ctx.people.some(x => x.manager_id === p.id))).map(p => p.id)
        await notifyMany(approvers, 'leave-request', `${forP?.name} requested ${t.name.toLowerCase()} leave`, `${days} day${days === 1 ? '' : 's'}, ${v.from} to ${v.to}${v.note ? ` - ${v.note}` : ''}`, '/hr/leave')
        toast(`Request submitted for ${days} day${days === 1 ? '' : 's'}. It comes off the balance once a supervisor approves it.`)
      } else {
        await notifyMany([forId], 'leave-booked', `${t.name} leave booked for you`, `${days} day${days === 1 ? '' : 's'}, ${v.from} to ${v.to}`, '/hr/leave')
        toast(`Recorded and approved for ${forP?.name}.`)
      }
    } catch (e) { toast((e as Error).message) }
  }

  const canRemove = (L: LeaveRow) => sup || (L.person_id === myId && L.status === 'pending')

  return (
    <div className="page wide">
      <div className="tbar">
        <div className="tdayhead"><b>Leave</b><small>{person?.name}, {year}</small></div>
        <PersonPick value={pid} onChange={setPid} />
        <label className="tpick"><span>Year</span><input type="number" min={2020} max={2100} value={year} onChange={e => +e.target.value && setYear(+e.target.value)} /></label>
        <button className="btn" onClick={request}>{sup && pid !== myId ? 'Book leave' : 'Request leave'}</button>
      </div>
      {queue.length > 0 && (
        <div className="tapprove">
          <h3>{queue.length} request{queue.length > 1 ? 's' : ''} awaiting your approval</h3>
          {queue.map(L => (
            <div key={L.id} className="qrow">
              <span className="qwho"><b>{name(L.person_id)}</b><small>{leaveType(L.type)?.name} - {L.days} day{Number(L.days) === 1 ? '' : 's'} - {L.from_date} to {L.to_date}{L.note ? ` - ${L.note}` : ''}</small></span>
              <button className="btn mini" onClick={() => admin.decideLeave(L, 'approved', leaveType(L.type)!.name).catch(e => toast(e.message))}>Approve</button>
              <button className="btn ghost mini" onClick={() => admin.decideLeave(L, 'rejected', leaveType(L.type)!.name).catch(e => toast(e.message))}>Reject</button>
            </div>
          ))}
        </div>
      )}
      <div className="tbal">
        {cards.map(c => <div key={c.name} className="bal"><b>{c.name}</b><div className="big">{c.big}</div><small>{c.sub}</small><cite>{c.cite}</cite></div>)}
      </div>
      <div className="tscroll">
        <table className="tsheet">
          <thead><tr><th>Type</th><th>Status</th><th>From</th><th>To</th><th className="num">Days</th><th>Pay</th><th>Article</th><th>Note</th><th></th></tr></thead>
          <tbody>
            {rows.length ? rows.map(L => {
              const t = leaveType(L.type)!
              return (
                <tr key={L.id}>
                  <td>{t.name}</td><td><span className={`st ${L.status}`}>{L.status}</span></td>
                  <td>{L.from_date}</td><td>{L.to_date}</td><td className="num">{L.days}</td>
                  <td>{t.paid === 'full' ? 'Full pay' : 'Unpaid'}</td><td>{t.cite}</td><td>{L.note}</td>
                  <td>{canRemove(L) && <button className="satbtn" onClick={async () => { if (await confirm('Remove this leave?', `${t.name}, ${L.from_date} to ${L.to_date}.`, 'Remove')) admin.removeLeave(L.id).catch(e => toast(e.message)) }}>remove</button>}</td>
                </tr>
              )
            }) : <tr><td colSpan={9} style={{ color: 'var(--mute)' }}>No leave recorded for {year}.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
