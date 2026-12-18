// Quasar · designed and built by Haze
import { useState } from 'react'
import { useMe } from '../../lib/auth'
import { KINDS, kindName, useChangelogAdmin, useChangelogs, useEntries, type Entry, type Kind } from '../../data/changelog'
import { MONTHNAME, fromYmd, todayYmd } from '../../domain/dates'
import { ask, type AskField } from '../../components/Ask'
import { toast } from '../../components/Toast'
import { PageSkeleton } from '../../components/Skeleton'
import '../../styles/recruit.css'
import '../../styles/changelog.css'

/* IT › Change log. A tab for each system IT looks after; in each, what changed, newest first,
   grouped by month and tagged New / Improved / Fixed / Removed / Security. Everyone reads it;
   whoever runs the floor adds, edits and renames. */
export function Changelog() {
  const me = useMe()
  const logs = useChangelogs()
  const entries = useEntries()
  const admin = useChangelogAdmin()
  const [tab, setTab] = useState<string | null>(null)
  const [kind, setKind] = useState<Kind | 'all'>('all')
  const [q, setQ] = useState('')
  if (!logs.data || !entries.data) return <PageSkeleton />

  const edit = me.can.full
  const log = logs.data.find(l => l.id === tab) ?? logs.data[0]
  const inLog = entries.data.filter(e => e.log_id === log?.id)
  const needle = q.trim().toLowerCase()
  const shown = inLog
    .filter(e => (kind === 'all' || e.kind === kind) && (!needle || `${e.title} ${e.body} ${e.version}`.toLowerCase().includes(needle)))
    .sort((a, b) => b.day.localeCompare(a.day) || b.created_at.localeCompare(a.created_at))
  const months = [...new Set(shown.map(e => e.day.slice(0, 7)))]
  const name = (id: string | null) => me.everyone.find(p => p.id === id)?.name ?? 'Unknown'

  /* one form for adding and editing */
  const fields = (e?: Entry): AskField[] => [
    { name: 'log', label: 'Log', type: 'select', value: e?.log_id ?? log?.id, options: logs.data!.map(l => ({ value: l.id, label: l.name })) },
    { name: 'day', label: 'Date', type: 'date', value: e?.day ?? todayYmd(), required: true },
    { name: 'kind', label: 'Type', type: 'select', value: e?.kind ?? 'improved', options: KINDS.map(k => ({ value: k.id, label: k.name })) },
    { name: 'version', label: 'Version', value: e?.version ?? '', placeholder: '2.4.0' },
    { name: 'title', label: 'What changed', value: e?.title ?? '', required: true },
    { name: 'body', label: 'Details', type: 'textarea', value: e?.body ?? '' },
  ]
  const row = (v: Record<string, string>) => ({ log_id: v.log, day: v.day, kind: v.kind as Kind, version: v.version.trim(), title: v.title.trim(), body: v.body.trim() })
  async function add() {
    const v = await ask({ title: 'Add to the change log', ok: 'Add', fields: fields() })
    if (!v) return
    setTab(v.log); setKind('all')          // show the log it went into, straight away
    try { await admin.addEntry(row(v)); toast('Added to the change log') } catch (e) { toast((e as Error).message) }
  }
  async function change(e: Entry) {
    const v = await ask({ title: 'Edit this change', ok: 'Save', fields: fields(e) })
    if (!v) return
    admin.updateEntry(e.id, row(v)).catch(er => toast(er.message))
  }
  async function remove(e: Entry) {
    if (await ask({ title: 'Delete this change?', intro: `"${e.title}" comes off the ${log?.name} log.`, ok: 'Delete', fields: [] }))
      admin.removeEntry(e.id).catch(er => toast(er.message))
  }
  async function editLog() {
    if (!log) return
    const v = await ask({ title: `Edit ${log.name}`, ok: 'Save', fields: [
      { name: 'name', label: 'Name', value: log.name, required: true },
      { name: 'url', label: 'Address (optional)', value: log.url, placeholder: 'https://example.com' },
    ] })
    if (v) admin.updateLog(log.id, { name: v.name.trim(), url: v.url.trim() }).catch(e => toast(e.message))
  }
  async function newLog() {
    const v = await ask({ title: 'New log', ok: 'Add', fields: [
      { name: 'name', label: 'Name', required: true, placeholder: 'Booking site' },
      { name: 'url', label: 'Address (optional)', placeholder: 'https://example.com' },
    ] })
    if (!v) return
    try { setTab(await admin.addLog(v.name.trim(), v.url.trim())) } catch (e) { toast((e as Error).message) }
  }
  async function dropLog() {
    if (!log) return
    const v = await ask({ title: `Delete the ${log.name} log?`, intro: `Its ${inLog.length} ${inLog.length === 1 ? 'entry goes' : 'entries go'} with it. This cannot be undone.`, ok: 'Delete', fields: [] })
    if (v) { admin.removeLog(log.id).catch(e => toast(e.message)); setTab(null) }
  }
  const safeUrl = log && /^https?:\/\//i.test(log.url) ? log.url : null

  return (
    <div className="page wide changelog">
      <header className="page-head">
        <div>
          <h1>Change log</h1>
          <p>What changed, and when, in the systems IT looks after.</p>
        </div>
        {edit && <button className="btn" onClick={add}>Add entry</button>}
      </header>

      <div className="segtabs" role="tablist" aria-label="Logs">
        {logs.data.map(l => (
          <button key={l.id} role="tab" aria-selected={l.id === log?.id} className={l.id === log?.id ? 'on' : ''} onClick={() => { setTab(l.id); setKind('all') }}>
            {l.name} <span className="segn">{entries.data!.filter(e => e.log_id === l.id).length}</span>
          </button>
        ))}
        {edit && <button className="segadd" onClick={newLog} aria-label="Add a log">+ Log</button>}
      </div>

      {log ? (
        <>
          <div className="loghead">
            <div>
              <h2>{log.name}</h2>
              {safeUrl ? <a href={safeUrl} target="_blank" rel="noreferrer noopener">{safeUrl.replace(/^https?:\/\//, '')} ↗</a> : <small className="muted">{inLog.length} {inLog.length === 1 ? 'change' : 'changes'} recorded</small>}
            </div>
            {edit && <><button className="btn mini ghost" onClick={editLog}>Edit log</button><button className="btn mini danger" onClick={dropLog}>Delete log</button></>}
          </div>

          <div className="rbar">
            <input className="input" type="search" placeholder="Search changes" aria-label="Search changes" value={q} onChange={e => setQ(e.target.value)} />
            <div className="kindchips" role="group" aria-label="Type">
              <button className={`fchip${kind === 'all' ? ' on' : ''}`} aria-pressed={kind === 'all'} onClick={() => setKind('all')}>All {inLog.length}</button>
              {KINDS.map(k => {
                const n = inLog.filter(e => e.kind === k.id).length
                return n ? <button key={k.id} className={`fchip k-${k.id}${kind === k.id ? ' on' : ''}`} aria-pressed={kind === k.id} onClick={() => setKind(kind === k.id ? 'all' : k.id)}>{k.name} {n}</button> : null
              })}
            </div>
          </div>

          {months.map(m => (
            <section key={m} className="clmonth" aria-label={monthTitle(m)}>
              <h3>{monthTitle(m)}</h3>
              <ol className="cllist tlist">
                {shown.filter(e => e.day.startsWith(m)).map(e => (
                  <li key={e.id} className="clentry" data-pending={e.id.startsWith('tmp-') || undefined}>
                    <time className="clday" dateTime={e.day}><b>{fromYmd(e.day).getDate()}</b><span>{MONTHNAME[fromYmd(e.day).getMonth()].slice(0, 3)}</span></time>
                    <div className="clbody">
                      <div className="cltop">
                        <span className={`kind k-${e.kind}`}>{kindName(e.kind)}</span>
                        {e.version && <span className="ver">v{e.version.replace(/^v/i, '')}</span>}
                      </div>
                      <h4>{e.title}</h4>
                      {e.body && <p>{e.body}</p>}
                      <div className="clfoot">
                        <small className="muted">{name(e.author)}</small>
                        {edit && <><button className="satbtn" onClick={() => change(e)}>Edit</button><button className="satbtn" onClick={() => remove(e)}>Delete</button></>}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))}
          {!shown.length && (
            <div className="clempty">
              {inLog.length ? <>Nothing matches{needle ? <> &ldquo;{q}&rdquo;</> : null}.</> : <>No changes recorded for {log.name} yet.{edit && <> <button className="btn mini" onClick={add}>Add the first</button></>}</>}
            </div>
          )}
        </>
      ) : <div className="clempty">No logs yet.{edit && <> <button className="btn mini" onClick={newLog}>Add one</button></>}</div>}
    </div>
  )
}

function monthTitle(ym: string) {
  const [y, m] = ym.split('-').map(Number)
  return `${MONTHNAME[m - 1]} ${y}`
}
