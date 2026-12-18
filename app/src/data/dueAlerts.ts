// Quasar · designed and built by Haze
import { useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { useMe } from '../lib/auth'
import { notify, type Note } from './notices'

/* Follow-ups that fall due become notifications of their own: once a follow-up given to you is
   due (or within the next ten minutes), the bell says so, once, and it links to Follow-ups.
   Checked when Quasar opens and every two minutes while it is in front. Nothing is sent for
   follow-ups that are done, and each one is told once (remembered here and in your notes). */

const EARLY = 10 * 60_000
const EVERY = 2 * 60_000
const STORE = 'quasar-due-told'
const linkFor = (id: string) => `/sales/followups?due=${id}`

function told(): string[] { try { return JSON.parse(localStorage.getItem(STORE) || '[]') } catch { return [] } }
function remember(ids: string[]) { try { localStorage.setItem(STORE, JSON.stringify([...told(), ...ids].slice(-300))) } catch { /* private mode */ } }

export function useDueAlerts(notes: Note[] | undefined) {
  const me = useMe()
  const pid = me.person?.id
  const ready = !!pid && !!notes
  useEffect(() => {
    if (!ready) return
    let stop = false
    const check = async () => {
      if (document.hidden) return
      const soon = new Date(Date.now() + EARLY).toISOString()
      const { data, error } = await supabase.from('sales_followups').select('id, record_id, due_at, kind, note')
        .eq('assignee', pid!).eq('done', false).lte('due_at', soon).order('due_at').limit(20)
      if (stop || error || !data?.length) return
      const already = new Set([...told(), ...(notes ?? []).filter(n => n.kind === 'followup-due').map(n => n.goto.split('due=')[1])])
      const fresh = (data as { id: string; record_id: string; due_at: string; kind: string; note: string }[]).filter(f => !already.has(f.id))
      if (!fresh.length) return
      remember(fresh.map(f => f.id))
      const { data: recs } = await supabase.from('sales_records').select('id, name').in('id', fresh.map(f => f.record_id))
      const name = (id: string) => (recs as { id: string; name: string }[] | null)?.find(r => r.id === id)?.name
      for (const f of fresh) {
        const late = new Date(f.due_at).getTime() < Date.now() - 60_000
        const what = f.kind === 'meeting' ? 'Meeting' : f.kind === 'task' ? 'Task' : 'Call'
        const when = new Date(f.due_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
        await notify(pid!, 'followup-due', `${what}${name(f.record_id) ? ` with ${name(f.record_id)}` : ''} ${late ? 'is overdue' : 'is due now'}`,
          `${when}${f.note ? ` - ${f.note}` : ''}`, linkFor(f.id)).catch(() => {})
      }
    }
    void check()
    const t = setInterval(check, EVERY)
    return () => { stop = true; clearInterval(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pid])
}
