// Quasar · designed and built by Haze
import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useSearchParams } from 'react-router'
import { useMe } from '../../lib/auth'
import { useConduct } from '../../data/conduct'
import { useBasePay } from '../../data/books'
import { useShifts } from '../../data/people'
import { useApplications } from '../../data/recruitment'
import { openHrFile, useHrDocAdmin, useHrDocs, useHrFiles } from '../../data/hr'
import {
  checks, COMPANY, derive, DOC_KINDS, endingSoon, fill, levelFor, missing, nextDocNo, pages, prefill, TEMPLATES,
  type DocKind, type HrDoc, type PriorWarning,
} from '../../domain/hrdocs'
import { strikeCount } from '../../domain/sales'
import { isActive } from '../../domain/people'
import { longDate, todayYmd } from '../../domain/dates'
import { ask } from '../../components/Ask'
import { PageSkeleton } from '../../components/Skeleton'
import { toast } from '../../components/Toast'
import '../../styles/ops.css'
import '../../styles/notices.css'
import '../../styles/hrdocs.css'
import legacyMark from '../../assets/esmnt-mark.svg'
import legacyWord from '../../assets/esmnt-wordmark.svg'

/* HR › Documents: the seven Arabic HR templates, filled from the person's file. Pick the person
   and the document, check the boxes on the left, print the page on the right. Printing keeps
   it on file with its number and the exact values used; once it comes back signed, mark how
   it was delivered and attach the scan. */

const DELIVERY: { value: HrDoc['delivery']; label: string }[] = [
  { value: '', label: 'Not delivered yet' }, { value: 'signed', label: 'Signed by them' }, { value: 'refused', label: 'Refused, two witnesses signed' },
]

export function Documents() {
  const me = useMe()
  const [params, setParams] = useSearchParams()
  const files = useHrFiles()
  const docs = useHrDocs()
  const conduct = useConduct()
  const pay = useBasePay()
  const shifts = useShifts().data ?? []
  const apps = useApplications(me.can.full)
  const admin = useHrDocAdmin()
  const [reopen, setReopen] = useState<HrDoc | null>(null)
  if (!me.person || !files.data || !docs.data || !conduct.data) return <PageSkeleton />

  const pid = params.get('p') || me.people.find(p => p.id !== me.person!.id)?.id || me.person.id
  const kind = (DOC_KINDS.includes(params.get('kind') as DocKind) ? params.get('kind') : 'warning') as DocKind
  const wid = params.get('w') ?? ''
  const person = me.everyone.find(p => p.id === pid)
  const go = (p: string, k: DocKind, w?: string) => { setReopen(null); setParams(new URLSearchParams({ p, kind: k, ...(w ? { w } : {}) }), { replace: true }) }

  const now = new Date(), today = todayYmd(now)
  const file = files.data[pid] ?? null
  const mine = files.data[me.person.id]
  const written = conduct.data.warnings.filter(w => w.person_id === pid && w.kind === 'written').sort((a, b) => b.day.localeCompare(a.day))
  const warning = conduct.data.warnings.find(w => w.id === wid && w.person_id === pid)
  const printedFor = (id: string) => docs.data.find(d => d.warning_id === id)
  const prior: PriorWarning[] = written.filter(w => w.id !== wid).map(w => ({ no: printedFor(w.id)?.doc_no ?? '', date: w.day }))
  const shift = shifts.find(s => s.id === person?.shift_id)
  const initial = reopen ? reopen.fields : person ? prefill(kind, {
    person, file, today, docNo: nextDocNo(kind, docs.data, today),
    salary: pay.data?.[pid] ?? null, shift: shift ? `${shift.start_time}-${shift.end_time}` : '',
    nameFromApplication: apps.data?.find(a => a.person_id === pid)?.name_ar || undefined,
    issuerName: mine?.name_ar ?? '', issuerTitle: mine?.title_ar ?? '',
    level: levelFor(strikeCount(conduct.data.warnings, pid, now)),
    warning: warning ? { ...warning, level: warning.level || (warning.kind === 'verbal' ? 'تنبيه خطي' : '') } : undefined,
    priorWarnings: prior,
  }) : {}
  const onFile = docs.data.filter(d => d.person_id === pid)
  const staff = [...me.everyone].sort((a, b) => Number(isActive(b)) - Number(isActive(a)) || a.name.localeCompare(b.name))
  const ending = endingSoon(Object.values(files.data), today, new Set(me.people.map(p => p.id)))
    .filter(f => !docs.data.some(d => d.person_id === f.person_id && d.kind === 'non_renewal' && d.fields.contract_end === f.contract_end))

  async function attach(d: HrDoc) {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'application/pdf,image/*' })
    input.onchange = () => { const f = input.files?.[0]; if (f) admin.uploadScan(d, f).then(() => toast('Signed copy attached')).catch(e => toast(e.message)) }
    input.click()
  }

  return (
    <div className="page wide hrdocs">
      <div className="tbar">
        <div className="tdayhead"><b>Documents</b><small>{person?.name}</small></div>
        <label className="tpick"><span>Person</span>
          <select value={pid} onChange={e => go(e.target.value, kind)}>
            {staff.map(p => <option key={p.id} value={p.id}>{p.name}{isActive(p) ? '' : ' (left)'}</option>)}
          </select></label>
        <div className="hrkinds" role="tablist" aria-label="Document">
          {DOC_KINDS.map(k => (
            <button key={k} role="tab" aria-selected={k === kind} className={`satbtn${k === kind ? ' on' : ''}`} onClick={() => go(pid, k)}>{TEMPLATES[k].name}</button>
          ))}
        </div>
      </div>

      {ending.length > 0 && (
        <div className="tapprove">
          <h3>Contracts ending in the next 30 days</h3>
          {ending.map(f => {
            const p = me.everyone.find(x => x.id === f.person_id)
            return (
              <div key={f.person_id} className="qrow">
                <span className="qwho"><b>{p?.name}</b><small>Ends {longDate(f.contract_end!)}. Renew it in writing, or give notice that it will not be renewed.</small></span>
                <button className="btn ghost" onClick={() => go(f.person_id, 'contract')}>New contract</button>
                <button className="btn ghost" onClick={() => go(f.person_id, 'non_renewal')}>Non-renewal letter</button>
              </div>
            )
          })}
        </div>
      )}

      {person && <Editor key={`${pid}|${kind}|${wid}|${reopen?.id ?? ''}`} kind={kind} pid={pid} name={person.name} initial={initial}
        warningId={warning?.id ?? null} reopened={reopen} hasNumber={!!file?.employee_no} />}

      <h3 className="hrsub">On file for {person?.name ?? 'them'}</h3>
      <div className="tscroll">
        <table className="tsheet">
          <thead><tr><th>Number</th><th>Document</th><th>Issued</th><th>By</th><th>Delivered</th><th>Signed copy</th><th></th></tr></thead>
          <tbody>
            {onFile.map(d => (
              <tr key={d.id}>
                <td>{d.doc_no || '-'}</td>
                <td dir="rtl" style={{ textAlign: 'start' }}>{TEMPLATES[d.kind]?.title ?? d.title}</td><td>{longDate(d.issued_on)}</td>
                <td>{me.everyone.find(p => p.id === d.issued_by)?.name ?? '-'}</td>
                <td><select className="hrdeliv" value={d.delivery} onChange={e => admin.setDelivery(d, e.target.value as HrDoc['delivery']).catch(er => toast(er.message))}>
                  {DELIVERY.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></td>
                <td>
                  {d.scan_path && <button className="satbtn" onClick={() => openHrFile(d.scan_path!).catch(e => toast(e.message))}>view</button>}
                  <button className="satbtn" onClick={() => attach(d)}>{d.scan_path ? 'replace' : 'attach'}</button>
                </td>
                <td>
                  <button className="satbtn" onClick={() => { setParams(new URLSearchParams({ p: pid, kind: d.kind }), { replace: true }); setReopen(d); window.scrollTo(0, 0) }}>open</button>
                  <button className="satbtn" onClick={async () => {
                    if (await ask({ title: `Remove ${d.doc_no || 'this document'}?`, intro: 'It comes off their file, with its signed copy. Use this only for one printed by mistake.', ok: 'Remove', fields: [] }))
                      admin.remove(d).catch(e => toast(e.message))
                  }}>remove</button>
                </td>
              </tr>
            ))}
            {!onFile.length && <tr><td colSpan={7} style={{ color: 'var(--mute)' }}>Nothing printed for {person?.name ?? 'them'} yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Editor({ kind, pid, name, initial, warningId, reopened, hasNumber }: {
  kind: DocKind; pid: string; name: string; initial: Record<string, string>; warningId: string | null; reopened: HrDoc | null; hasNumber: boolean
}) {
  const me = useMe()
  const admin = useHrDocAdmin()
  const [v, setRaw] = useState(initial)
  const set = (k: string, x: string) => setRaw(derive(kind, { ...v, [k]: x }))
  const t = TEMPLATES[kind]
  const text = fill(kind, v)
  const sheets = pages(text)
  const gaps = missing(kind, v)
  const rules = checks(kind, v)
  const box = useRef<HTMLDivElement>(null)
  const [over, setOver] = useState(false)
  /* each sheet is one A4 page; anything that does not fit is cut off on paper */
  useLayoutEffect(() => {
    const els = box.current?.querySelectorAll<HTMLElement>('.hrsheet:not(.flow)') ?? []
    setOver([...els].some(el => el.scrollHeight > el.clientHeight + 1))
  }, [text])

  async function print() {
    if (!reopened) {
      if (kind === 'termination' && !await ask({
        title: 'Before you issue this', ok: 'None of these - issue it', fields: [],
        intro: `Is ${name} pregnant or on maternity leave, or on sick or annual leave? Notice cannot be served on someone in those cases (Labour Law Art. 27). If any of them applies, stop here and talk to the lawyer.`,
      })) return
      try {
        await admin.file({ person_id: pid, kind, doc_no: v.doc_no, title: `${t.title} - ${v.name}`, fields: v, warning_id: warningId, issued_on: v.date || todayYmd(), issued_by: me.person!.id })
        toast(`${v.doc_no} kept on file`)
      } catch (e) { toast((e as Error).message); return }
    }
    window.print()
  }

  const page = (blocks: ReturnType<typeof pages>[number], i: number) => (
    <div key={i} className={`hrsheet${t.flow ? ' flow' : ''}`} dir="rtl" lang="ar">
      <header className="hrhead">
        <div className="hrco"><b>{COMPANY.name}</b><small>مراكز اتصال · عمّان، الأردن</small></div>
        <div className="hrlogo" dir="ltr"><img src={legacyMark} alt="" /><img src={legacyWord} alt={COMPANY.brand} /></div>
      </header>
      {blocks.map((b, j) => {
        if (b.t === 'title') return <h1 key={j}>{b.text}</h1>
        if (b.t === 'h2') return <h2 key={j}>{b.text}</h2>
        if (b.t === 'row') return <div key={j} className="hrrow">{b.cells.map((c, k) => <span key={k}>{c}</span>)}</div>
        if (b.t === 'sign') return <div key={j} className="hrsign">{b.cells.map((c, k) => <div key={k}>{c.map((l, m) => m === 0 ? <b key={m}>{l}</b> : <span key={m}>{l}</span>)}</div>)}</div>
        if (b.t === 'small') return <p key={j} className="hrsmall">{b.text}</p>
        if (b.t === 'gap') return null
        return <p key={j}>{b.text}</p>
      })}
      <footer className="hrfoot"><span>{COMPANY.line} | {COMPANY.web}</span><span dir="ltr">{v.doc_no}{sheets.length > 1 ? ` · ${i + 1}/${sheets.length}` : ''}</span></footer>
    </div>
  )

  return (
    <div className="hrcols">
      <form className="hrform card" onSubmit={e => { e.preventDefault(); print() }}>
        {reopened && <p className="hrnote">{reopened.doc_no}, printed {longDate(reopened.issued_on)}. Printing again does not file another copy.</p>}
        {!hasNumber && <p className="hrnote warn">No employee number on file. <Link to={`/hr/people/${pid}`}>Add it to their HR file</Link> and it fills in here every time.</p>}
        {t.fields.map(f => (
          <label key={f.key} className="field"><span>{f.label}</span>
            {f.type === 'select' ? (
              <select dir="rtl" value={v[f.key] ?? ''} onChange={e => set(f.key, e.target.value)}>
                {!f.options?.includes(v[f.key]) && <option value={v[f.key]}>{v[f.key] || '-'}</option>}
                {f.options?.map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : f.type === 'textarea' ? (
              <textarea dir="rtl" rows={2} value={v[f.key] ?? ''} onChange={e => set(f.key, e.target.value)} />
            ) : (
              <input dir={f.type === 'date' || f.type === 'number' || f.auto ? 'ltr' : 'rtl'} type={f.type ?? 'text'} readOnly={f.auto}
                value={v[f.key] ?? ''} onChange={e => set(f.key, e.target.value)} />
            )}
          </label>
        ))}
        {rules.map(r => <p key={r} className="hrnote warn">{r}</p>)}
        {gaps.length > 0 && <p className="hrnote">Still empty, and printed as a dotted line: {gaps.map(g => g.label).join(', ')}.</p>}
        {over && <p className="hrnote warn">This runs over the page. Shorten the text in the boxes above.</p>}
        <button className="btn" type="submit">{reopened ? 'Print again' : 'Print and keep on file'}</button>
      </form>

      <div className="hrpreview" ref={box}>{sheets.map(page)}</div>
      {createPortal(<div className="hrprint">{sheets.map(page)}</div>, document.body)}
    </div>
  )
}
