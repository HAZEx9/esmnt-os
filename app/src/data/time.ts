// Quasar · designed and built by Haze
import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useMe } from '../lib/auth'
import { useShifts } from './people'
import { useLive } from './realtime'
import { optimistic, tempId } from '../lib/optimistic'
import { addDays, nowHhmm, since, todayYmd } from '../domain/dates'
import { activeDate, dayKey, entry, punchDate, runningBreak, whyNoBreak, type ClockDay, type Holiday, type Leave, type Settings, type Spin, type Suspension, type TimeCtx } from '../domain/time'
import { awayDef, type AwayId, type BreakId } from '../domain/constants'

const hm = (t: string | null) => (t ? t.slice(0, 5) : null)
const WINDOW_DAYS = 70                              // enough for this week, last month and break credits

export const timeKey = ['time'] as const

interface TimeRows {
  days: ClockDay[]; leave: Leave[]; suspensions: Suspension[]; saturdays: string[]
  holidays: Holiday[]; spins: Spin[]; settings: Settings
}

async function loadTime(): Promise<TimeRows> {
  const from = addDays(todayYmd(), -WINDOW_DAYS)
  const [cd, br, aw, lv, su, sa, an, sp, st] = await Promise.all([
    supabase.from('clock_days').select('*').gte('day', from),
    supabase.from('breaks').select('*').gte('day', from),
    supabase.from('away').select('*').gte('day', from),
    supabase.from('leave_requests').select('*'),
    supabase.from('suspensions').select('id,person_id,from_date,to_date,reason'),
    supabase.from('saturdays').select('*'),
    supabase.from('announcements').select('title,holiday_from,holiday_to').eq('tag', 'holiday'),
    supabase.from('spins').select('*'),
    supabase.from('settings').select('*').single(),
  ])
  for (const r of [cd, br, aw, lv, su, sa, an, sp, st]) if (r.error) throw r.error
  const map = new Map<string, ClockDay>()
  for (const r of cd.data!) {
    map.set(dayKey(r.person_id, r.day), {
      person_id: r.person_id, day: r.day, clock_in: hm(r.clock_in), clock_out: hm(r.clock_out),
      manual_break: r.manual_break, breaks: {}, away: {},
    })
  }
  for (const r of br.data!) {
    const e = map.get(dayKey(r.person_id, r.day))
    if (e) e.breaks[r.kind as BreakId] = { used: r.used_min, since: hm(r.running_since) }
  }
  for (const r of aw.data!) {
    const e = map.get(dayKey(r.person_id, r.day))
    if (e) e.away[r.kind as AwayId] = { used: r.used_min, since: hm(r.running_since) }
  }
  return {
    days: [...map.values()],
    leave: lv.data as Leave[],
    suspensions: su.data as Suspension[],
    saturdays: sa.data!.map(r => dayKey(r.person_id, r.day)),
    holidays: an.data!.map(a => ({ from: a.holiday_from, to: a.holiday_to ?? a.holiday_from, name: a.title })),
    spins: sp.data as Spin[],
    settings: st.data as Settings,
  }
}

/** a clock that ticks, so running breaks and open shifts count up on screen */
export function useNow(everyMs = 20_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), everyMs); return () => clearInterval(t) }, [everyMs])
  return now
}

/** Everything the time rules need, kept live. */
export function useTimeCtx(): { ctx: TimeCtx | null; isLoading: boolean; error: unknown } {
  const me = useMe()
  const shifts = useShifts()
  const now = useNow()
  useLive(['clock_days', 'breaks', 'away', 'leave_requests', 'spins', 'announcements'], timeKey)
  const q = useQuery({ queryKey: timeKey, queryFn: loadTime })
  const ctx = useMemo<TimeCtx | null>(() => {
    if (!q.data || !shifts.data) return null
    return {
      people: me.people, shifts: shifts.data, settings: q.data.settings,
      days: new Map(q.data.days.map(d => [dayKey(d.person_id, d.day), d])),
      leave: q.data.leave, holidays: q.data.holidays, suspensions: q.data.suspensions,
      saturdays: new Set(q.data.saturdays), spins: q.data.spins, now,
    }
  }, [q.data, shifts.data, me.people, now])
  return { ctx, isLoading: q.isLoading || shifts.isLoading, error: q.error ?? shifts.error }
}

/* ---- notifications ---- */
export async function notify(recipient: string, kind: string, title: string, body: string, goto: string) {
  await supabase.from('notifications').insert({ recipient, kind, title, body, goto })
}

/* ---- punching and breaks: always for yourself ---- */
function fail(error: { message: string } | null) { if (error) throw new Error(error.message) }

/* One person's day in the cached rows, changed the way the write will change it - so the
   screen can move first (see lib/optimistic). A day not seen yet starts empty. */
function patchDay(rows: TimeRows, pid: string, day: string, fn: (d: ClockDay) => ClockDay): TimeRows {
  const i = rows.days.findIndex(d => d.person_id === pid && d.day === day)
  const next = fn(i >= 0 ? rows.days[i] : { person_id: pid, day, clock_in: null, clock_out: null, manual_break: 75, breaks: {}, away: {} })
  return { ...rows, days: i >= 0 ? rows.days.map((d, j) => (j === i ? next : d)) : [...rows.days, next] }
}
/** a running stretch with what it has run so far added in, stopped */
const banked = (rec: { used: number; since: string | null }) => ({ used: rec.used + (rec.since ? since(rec.since) : 0), since: null })

export function useClock() {
  const qc = useQueryClient()
  const me = useMe()
  const pid = me.person?.id

  return {
    async clockIn(ctx: TimeCtx) {
      if (!pid) return
      const d = punchDate(ctx, pid), t = nowHhmm()
      await optimistic<TimeRows>(qc, timeKey, r => patchDay(r, pid, d, e => ({ ...e, clock_in: t })),
        async () => fail((await supabase.from('clock_days').upsert({ person_id: pid, day: d, clock_in: t, updated_by: pid })).error))
    },
    /** nothing outlives the shift: a running break or training block is banked first */
    async clockOut(ctx: TimeCtx) {
      if (!pid) return
      const d = activeDate(ctx, pid), e = entry(ctx, pid, d), t = nowHhmm()
      const rb = runningBreak(e)
      const runningAway = Object.entries(e?.away ?? {}).filter(([, rec]) => rec?.since) as [AwayId, { used: number; since: string }][]
      await optimistic<TimeRows>(qc, timeKey,
        r => patchDay(r, pid, d, x => ({
          ...x, clock_out: t,
          breaks: rb ? { ...x.breaks, [rb]: banked(x.breaks[rb]!) } : x.breaks,
          away: { ...x.away, ...Object.fromEntries(runningAway.map(([k, rec]) => [k, banked(rec)])) },
        })),
        async () => {
          if (rb && e) {
            const b = banked(e.breaks[rb]!)
            fail((await supabase.from('breaks').update({ used_min: b.used, running_since: null }).match({ person_id: pid, day: d, kind: rb })).error)
          }
          for (const [kind, rec] of runningAway) {
            fail((await supabase.from('away').update({ used_min: banked(rec).used, running_since: null }).match({ person_id: pid, day: d, kind })).error)
          }
          fail((await supabase.from('clock_days').update({ clock_out: t, updated_by: pid }).match({ person_id: pid, day: punchDate(ctx, pid) })).error)
        })
    },
    async clear(ctx: TimeCtx) {
      if (!pid) return
      const d = activeDate(ctx, pid)
      await optimistic<TimeRows>(qc, timeKey, r => patchDay(r, pid, d, e => ({ ...e, clock_in: null, clock_out: null })),
        async () => fail((await supabase.from('clock_days').update({ clock_in: null, clock_out: null, updated_by: pid }).match({ person_id: pid, day: d })).error))
    },
    /** start, pause or resume one of your breaks; returns why not, or '' */
    async toggleBreak(ctx: TimeCtx, which: BreakId): Promise<string> {
      if (!pid) return ''
      const why = whyNoBreak(ctx, pid, which)
      if (why) return why
      const d = activeDate(ctx, pid), rec = entry(ctx, pid, d)?.breaks[which]
      const next = rec?.since ? banked(rec) : { used: rec?.used ?? 0, since: nowHhmm() }
      await optimistic<TimeRows>(qc, timeKey, r => patchDay(r, pid, d, e => ({ ...e, breaks: { ...e.breaks, [which]: next } })),
        async () => fail((await supabase.from('breaks').upsert({ person_id: pid, day: d, kind: which, used_min: next.used, running_since: next.since })).error))
      return ''
    },
  }
}

/* ---- training and meeting: a supervisor or payroll puts someone else on one ---- */
export function useAway() {
  const qc = useQueryClient()
  const me = useMe()
  return async (ctx: TimeCtx, pid: string, kind: AwayId): Promise<string> => {
    /* full access for anyone; a team lead for the people who report to them (the database checks the same) */
    const team = me.can.supervise && me.people.some(p => p.id === pid && p.manager_id === me.person?.id)
    if (!me.can.full && !team) return 'Only their supervisor can do this.'
    const d = activeDate(ctx, pid), e = entry(ctx, pid, d)
    if (!e?.clock_in || e.clock_out) return 'They are not on shift.'
    if (runningBreak(e)) return 'They are on a break. Stop that first.'
    const running = Object.entries(e.away).find(([, r]) => r?.since)?.[0]
    if (running && running !== kind) return `They are already in ${awayDef(running).name}.`
    const rec = e.away[kind]
    const starting = !rec?.since
    const next = starting ? { used: rec?.used ?? 0, since: nowHhmm() } : banked(rec!)
    await optimistic<TimeRows>(qc, timeKey, r => patchDay(r, pid, d, x => ({ ...x, away: { ...x.away, [kind]: next } })),
      async () => fail((await supabase.from('away').upsert({ person_id: pid, day: d, kind, used_min: next.used, running_since: next.since, set_by: me.person!.id })).error))
    await notify(pid, 'away', `${starting ? 'You are marked as' : 'You are back from'} ${awayDef(kind).name.toLowerCase()}`,
      `Set by ${me.person?.name ?? 'your supervisor'}. It is paid time and does not touch your breaks.`, '/ops/today')
    return ''
  }
}

/* ---- a person's punches for any range: the timesheet's month, the year for leave ---- */
export function useClockRange(pid: string | undefined, from: string, to: string) {
  useLive(['clock_days', 'breaks', 'away'], ['clock-range', pid, from, to], !!pid)
  return useQuery({
    queryKey: ['clock-range', pid, from, to],
    enabled: !!pid,
    queryFn: async (): Promise<ClockDay[]> => {
      const [cd, br, aw] = await Promise.all([
        supabase.from('clock_days').select('*').eq('person_id', pid!).gte('day', from).lte('day', to),
        supabase.from('breaks').select('*').eq('person_id', pid!).gte('day', from).lte('day', to),
        supabase.from('away').select('*').eq('person_id', pid!).gte('day', from).lte('day', to),
      ])
      for (const r of [cd, br, aw]) if (r.error) throw r.error
      const map = new Map<string, ClockDay>()
      for (const r of cd.data!) map.set(r.day, { person_id: r.person_id, day: r.day, clock_in: hm(r.clock_in), clock_out: hm(r.clock_out), manual_break: r.manual_break, breaks: {}, away: {} })
      for (const r of br.data!) { const e = map.get(r.day); if (e) e.breaks[r.kind as BreakId] = { used: r.used_min, since: hm(r.running_since) } }
      for (const r of aw.data!) { const e = map.get(r.day); if (e) e.away[r.kind as AwayId] = { used: r.used_min, since: hm(r.running_since) } }
      return [...map.values()]
    },
  })
}
/** the shared context with a range of someone's punches folded in */
export function withDays(ctx: TimeCtx, days: ClockDay[] | undefined): TimeCtx {
  if (!days?.length) return ctx
  const m = new Map(ctx.days)
  for (const d of days) m.set(dayKey(d.person_id, d.day), d)
  return { ...ctx, days: m }
}

/* ---- corrections, Saturdays and leave ---- */
export function useTimeAdmin() {
  const qc = useQueryClient()
  const me = useMe()
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: timeKey }), qc.invalidateQueries({ queryKey: ['clock-range'] })])
  return {
    /** a supervisor corrects a punch or the manual break; the rep who owns it cannot */
    async correct(pid: string, day: string, patch: { clock_in?: string | null; clock_out?: string | null; manual_break?: number }) {
      fail((await supabase.from('clock_days').upsert({ person_id: pid, day, ...patch, updated_by: me.person!.id, updated_at: new Date().toISOString() })).error)
      await refresh()
    },
    async toggleSaturday(pid: string, day: string, on: boolean) {
      const k = dayKey(pid, day)
      await optimistic<TimeRows>(qc, timeKey, r => ({ ...r, saturdays: on ? [...r.saturdays, k] : r.saturdays.filter(s => s !== k) }),
        async () => {
          if (on) fail((await supabase.from('saturdays').insert({ person_id: pid, day })).error)
          else fail((await supabase.from('saturdays').delete().match({ person_id: pid, day })).error)
        }, [['clock-range']])
      await notify(pid, 'saturday', on ? `You are working Saturday ${day}` : `Saturday ${day} is no longer yours`,
        on ? `Assigned by ${me.person?.name ?? 'your supervisor'}.` : 'The assignment was withdrawn.', '/hr/timesheet')
    },
    async requestLeave(row: { person_id: string; type: string; from_date: string; to_date: string; days: number; note: string; status: 'pending' | 'approved' }) {
      const now = new Date().toISOString(), by = me.person!.id
      const full = { ...row, created_by: by, decided_by: row.status === 'approved' ? by : null, decided_at: row.status === 'approved' ? now : null }
      await optimistic<TimeRows>(qc, timeKey, r => ({ ...r, leave: [...r.leave, { ...full, id: tempId(), created_at: now }] }),
        async () => fail((await supabase.from('leave_requests').insert(full)).error), [['clock-range']])
    },
    async decideLeave(L: Leave, status: 'approved' | 'rejected', typeName: string) {
      const now = new Date().toISOString(), by = me.person!.id
      await optimistic<TimeRows>(qc, timeKey, r => ({ ...r, leave: r.leave.map(x => (x.id === L.id ? { ...x, status, decided_by: by, decided_at: now } : x)) }),
        async () => fail((await supabase.from('leave_requests').update({ status, decided_by: by, decided_at: now }).eq('id', L.id)).error), [['clock-range']])
      await notify(L.person_id, `leave-${status}`, `${typeName} leave ${status}`,
        `${L.days} day${Number(L.days) === 1 ? '' : 's'}, ${L.from_date} to ${L.to_date} - by ${me.person?.name ?? 'your supervisor'}`, '/hr/leave')
    },
    async removeLeave(id: string) {
      await optimistic<TimeRows>(qc, timeKey, r => ({ ...r, leave: r.leave.filter(x => x.id !== id) }),
        async () => fail((await supabase.from('leave_requests').delete().eq('id', id)).error), [['clock-range']])
    },
  }
}
