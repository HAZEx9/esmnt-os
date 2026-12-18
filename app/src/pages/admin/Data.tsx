// Quasar · designed and built by Haze
import { useState } from 'react'
import { useMe } from '../../lib/auth'
import { supabase } from '../../lib/supabase'
import { useDeskAdmin, useDesks } from '../../data/desks'
import { inventoryCsv } from '../../domain/floor'
import { ask } from '../../components/Ask'
import { toast } from '../../components/Toast'
import '../../styles/admin.css'

/* Every table the app keeps, in the order a restore would need them: settings and people
   first, then what hangs off them. Uploaded files stay in Cloud Storage; only their paths
   are in the backup. A new table must be added here, or the backup leaves it out. */
const TABLES = [
  /* the set-up */
  'shifts', 'settings', 'roles', 'people', 'profiles', 'pending_links', 'avatars', 'home_pins',
  /* the floor and time */
  'desks', 'desk_items', 'clock_days', 'breaks', 'away', 'saturdays', 'leave_requests',
  /* HR */
  'suspensions', 'warnings', 'hr_files', 'hr_documents',
  'applications', 'application_events', 'interview_questions', 'interviews', 'interview_answers',
  /* pay and the books */
  'deals', 'spins', 'base_pay', 'commission_filings', 'fin_lines', 'dividends', 'bank_withdrawals',
  /* sales */
  'sales_pipelines', 'sales_stages', 'sales_statuses', 'sales_fields', 'sales_views', 'sales_records',
  'sales_activity', 'sales_followups', 'sales_debts', 'sales_playbook', 'sales_tree_nodes', 'website_messages',
  /* talking to each other */
  'announcements', 'chat_groups', 'chat_messages', 'chat_reads', 'requests', 'request_replies', 'notifications',
  /* learning and IT */
  'courses', 'course_assignments', 'course_progress', 'tickets', 'changelogs', 'changelog_entries',
]

function download(name: string, body: string, type: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([body], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/* Admin › Data: a copy of everything as one file, the floor inventory as a spreadsheet,
   and the floor plan reset. */
export function Data() {
  const me = useMe()
  const desks = useDesks().data ?? []
  const deskAdmin = useDeskAdmin()
  const [busy, setBusy] = useState('')

  async function backup() {
    setBusy('backup')
    try {
      const tables: Record<string, unknown[]> = {}
      const skipped: string[] = []
      for (const t of TABLES) {
        /* page through, so a long history is not cut off at the first thousand rows */
        const rows: unknown[] = []
        for (let from = 0; ; from += 1000) {
          const { data, error } = await supabase.from(t).select('*').range(from, from + 999)
          /* a table this login may not read at all is noted, not fatal: the rest still saves */
          if (error) { skipped.push(t); break }
          rows.push(...data)
          if (data.length < 1000) break
        }
        if (!skipped.includes(t)) tables[t] = rows
      }
      const stamp = new Date().toISOString()
      download(`quasar-backup-${stamp.slice(0, 10)}.json`, JSON.stringify({ app: 'quasar', format: 3, saved: stamp, tables }, null, 2), 'application/json')
      const n = Object.values(tables).reduce((a, r) => a + r.length, 0)
      toast(`Backed up ${n} records from ${Object.keys(tables).length} tables${skipped.length ? ` (not allowed to read: ${skipped.join(', ')})` : ''}`)
    } catch (e) { toast(`Backup failed - ${(e as Error).message}`) } finally { setBusy('') }
  }

  async function reset() {
    const ok = await ask({ title: 'Reset the floor plan?', ok: 'Reset every desk', fields: [],
      intro: 'Every desk goes back to unchecked: equipment status, asset tags, who sits where and notes are cleared. Desk positions and people stay.' })
    if (!ok) return
    setBusy('reset')
    try { await deskAdmin.resetAll(desks); toast(`Reset ${desks.length} desks`) } catch (e) { toast((e as Error).message) } finally { setBusy('') }
  }

  const name = (id: string) => me.everyone.find(p => p.id === id)?.name ?? id
  return (
    <div className="page settings">
      <div className="page-head"><div><h1>Data</h1><p>Copies of what ESMNT OS holds, and the floor plan reset.</p></div></div>
      <div className="setcard">
        <strong>Backup</strong>
        <p>Everything — people, time, leave, pay, conduct, HR files, recruitment, sales, chat, requests, announcements, courses, the books, IT, roles and settings — as one file. Uploaded files (CVs, recordings, scans) are not in it; the database is also backed up every day on Google Cloud.</p>
        <button className="btn" disabled={!!busy} onClick={backup}>{busy === 'backup' ? 'Gathering…' : 'Download backup'}</button>
      </div>
      <div className="setcard">
        <strong>Floor inventory</strong>
        <p>Every desk with the status and asset tag of each piece of kit, as a spreadsheet.</p>
        <button className="btn ghost" disabled={!desks.length} onClick={() => download('quasar-floor-inventory.csv', inventoryCsv(desks, name), 'text/csv')}>Export inventory</button>
      </div>
      <div className="setcard danger">
        <strong>Reset floor plan</strong>
        <p>Puts every desk back to unchecked and clears asset tags, agents and notes. People stay.</p>
        <button className="btn ghost danger" disabled={!!busy || !desks.length} onClick={reset}>{busy === 'reset' ? 'Resetting…' : 'Reset floor plan'}</button>
      </div>
    </div>
  )
}
