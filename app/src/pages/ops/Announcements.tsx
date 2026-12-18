// Quasar · designed and built by Haze
import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useMe } from '../../lib/auth'
import { supabase } from '../../lib/supabase'
import { annKey, notifyMany, useAnnouncements, type Announcement } from '../../data/notices'
import { ATT_ACCEPT, MAX_ATTACHMENTS, checkFile, extOf, kindOf, removeAttachments, sizeText, typeFor, uploadAttachment, useAttachmentUrls, type Attachment } from '../../data/annFiles'
import { timeKey } from '../../data/time'
import type { AnnTag } from '../../domain/constants'
import { eachDate, longDate, todayYmd, whenText } from '../../domain/dates'
import { ask } from '../../components/Ask'
import { toast } from '../../components/Toast'
import { optimistic } from '../../lib/optimistic'
import '../../styles/notices.css'
import '../../styles/ops.css'

const TAGS: { id: AnnTag; name: string; sup?: boolean }[] = [
  { id: 'info', name: 'General info' },
  { id: 'holiday', name: 'Company holiday', sup: true },     // sets days off, so supervisors only
  { id: 'policy', name: 'Policy' },
  { id: 'event', name: 'Event' },
  { id: 'urgent', name: 'Urgent' },
]
const tagName = (t: AnnTag) => TAGS.find(x => x.id === t)?.name ?? t

function holidayRange(from: string, to: string) {
  let n = 0; eachDate(from, to, () => n++)
  return from === to ? longDate(from) : `${longDate(from)} to ${longDate(to)} (${n} days)`
}

/* Operations › Announcements: company notices, pinned or not. A Company holiday carries
   dates and becomes days off on everyone's calendar. */
export function Announcements() {
  const me = useMe()
  const qc = useQueryClient()
  const list = useAnnouncements().data ?? []
  const [filter, setFilter] = useState<AnnTag | 'all'>('all')
  const [composing, setComposing] = useState(false)
  const name = (id: string | null) => me.everyone.find(p => p.id === id)?.name ?? 'Unattributed'
  const refresh = () => { qc.invalidateQueries({ queryKey: annKey }); qc.invalidateQueries({ queryKey: timeKey }) }

  const counts: Record<string, number> = {}
  for (const a of list) counts[a.tag] = (counts[a.tag] ?? 0) + 1
  const chips = [{ id: 'all' as const, name: 'All', n: list.length }, ...TAGS.filter(t => counts[t.id]).map(t => ({ id: t.id, name: t.name, n: counts[t.id] }))]
  const shown = [...list].sort((a, b) => (+b.pinned - +a.pinned) || b.created_at.localeCompare(a.created_at)).filter(a => filter === 'all' || a.tag === filter)
  const mayEdit = (a: Announcement) => a.posted_by === me.person?.id || me.can.supervise

  /* both show at once and come back with a message if the database says no */
  const write = (q: PromiseLike<{ error: { message: string } | null }>) => async () => { const { error } = await q; if (error) throw new Error(error.message) }
  async function togglePin(a: Announcement) {
    await optimistic<Announcement[]>(qc, annKey, l => l.map(x => (x.id === a.id ? { ...x, pinned: !a.pinned } : x)),
      write(supabase.from('announcements').update({ pinned: !a.pinned }).eq('id', a.id))).catch(e => toast(e.message))
  }
  async function remove(a: Announcement) {
    const v = await ask({ title: `Remove "${a.title}"?`, intro: a.holiday_from ? `The ${holidayRange(a.holiday_from, a.holiday_to ?? a.holiday_from)} holiday comes off the calendar with it.` : undefined, ok: 'Remove', fields: [] })
    if (!v) return
    const gone = await optimistic<Announcement[]>(qc, annKey, l => l.filter(x => x.id !== a.id),
      write(supabase.from('announcements').delete().eq('id', a.id)), [timeKey]).then(() => true, e => { toast(`Could not remove it: ${e.message}`); return false })
    /* the files go with it; one left behind is only storage, so no error for that */
    if (gone && a.attachments?.length) removeAttachments(a.attachments.map(f => f.path)).catch(() => {})
  }

  return (
    <div className="page wide">
      <div className="tbar">
        <div className="tdayhead"><b>Announcements</b><small>Posted to everyone. Pinned notices stay at the top.</small></div>
        {me.can.announce
          ? <button className="btn" onClick={() => setComposing(c => !c)}>New announcement</button>
          : <small className="annnoperm">Only people an owner allows can post here.</small>}
      </div>
      {composing && me.can.announce && <Compose onDone={() => { setComposing(false); refresh() }} />}
      {chips.length > 1 && (
        <div className="annfilter">{chips.map(c => <button key={c.id} className={`fchip${filter === c.id ? ' on' : ''}`} onClick={() => setFilter(c.id)}>{c.name} {c.n}</button>)}</div>
      )}
      <div className="annlist">
        {shown.length ? shown.map(a => (
          <article key={a.id} className={`anncard${a.pinned ? ' pin' : ''} t-${a.tag}`}>
            <div className="annhead">
              <span className={`tag t-${a.tag}`}>{tagName(a.tag)}</span>
              {a.pinned && <span className="pinmark">Pinned</span>}
              <b>{a.title}</b><time>{whenText(a.created_at)}</time>
            </div>
            {a.body && <p>{a.body}</p>}
            {!!a.attachments?.length && <Attachments files={a.attachments} />}
            {a.holiday_from && <span className="holdates">Office closed {holidayRange(a.holiday_from, a.holiday_to ?? a.holiday_from)}. Paid at 150% if worked (Art. 59(B)) and not counted against annual leave (Art. 61(A)).</span>}
            <div className="annmeta">
              <span className="annby">{name(a.posted_by)}</span><span className="sp" />
              {mayEdit(a) && <>
                <button className={`satbtn${a.pinned ? ' on' : ''}`} onClick={() => togglePin(a)}>{a.pinned ? 'unpin' : 'pin'}</button>
                <button className="satbtn" onClick={() => remove(a)}>remove</button>
              </>}
            </div>
          </article>
        )) : <p className="tnote">{me.can.announce ? <>Nothing posted yet. Use <b>New announcement</b> to write the first one.</> : 'Nothing posted yet.'}</p>}
      </div>
    </div>
  )
}

function Compose({ onDone }: { onDone: () => void }) {
  const me = useMe()
  const [f, setF] = useState({ title: '', body: '', tag: 'info' as AnnTag, pin: false, from: todayYmd(), to: todayYmd() })
  const [busy, setBusy] = useState<string | null>(null)
  const [picked, setPicked] = useState<File[]>([])
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const isHol = f.tag === 'holiday'

  function add(list: FileList | File[] | null) {
    const files = [...(list ?? [])]
    const ok: File[] = []
    for (const file of files) {
      const why = checkFile(file)
      if (why) toast(why)
      else if (!picked.some(p => p.name === file.name && p.size === file.size)) ok.push(file)
    }
    const room = MAX_ATTACHMENTS - picked.length
    if (ok.length > room) toast(`An announcement can carry up to ${MAX_ATTACHMENTS} files.`)
    if (room > 0) setPicked(p => [...p, ...ok.slice(0, room)])
  }
  function drop(e: DragEvent) { e.preventDefault(); setOver(false); add(e.dataTransfer.files) }
  const tags = TAGS.filter(t => me.can.supervise || !t.sup)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const title = f.title.trim(), body = f.body.trim()
    if (!title) { toast('Give it a title.'); return }
    if (isHol && !f.from) { toast('Pick the first day off.'); return }
    if (isHol && f.to < f.from) { toast('The last day off cannot fall before the first.'); return }
    /* files first, so the post never shows with one missing; if the post fails they go again */
    const attachments: Attachment[] = []
    try {
      for (const [i, file] of picked.entries()) {
        setBusy(picked.length > 1 ? `Uploading ${i + 1} of ${picked.length}…` : 'Uploading…')
        attachments.push(await uploadAttachment(file))
      }
    } catch (e) {
      toast(`Could not upload: ${(e as Error).message}`)
      removeAttachments(attachments.map(a => a.path)).catch(() => {})
      setBusy(null); return
    }
    setBusy('Posting…')
    const { error } = await supabase.from('announcements').insert({
      title, body, tag: f.tag, posted_by: me.person!.id,
      pinned: isHol ? true : f.pin,                                  // holidays always pin
      holiday_from: isHol ? f.from : null, holiday_to: isHol ? (f.to || f.from) : null,
      attachments,
    })
    if (error) { toast(error.message); removeAttachments(attachments.map(a => a.path)).catch(() => {}); setBusy(null); return }
    const everyone = me.people.map(p => p.id)
    if (isHol) await notifyMany(everyone, 'holiday', `Company holiday: ${title}`, holidayRange(f.from, f.to || f.from), '/ops/announcements')
    else await notifyMany(everyone, 'announcement', `${tagName(f.tag)}: ${title}`, body.slice(0, 110), '/ops/announcements')
    setBusy(null)
    onDone()
  }

  return (
    <form className={`anncompose${over ? ' drop' : ''}`} onSubmit={submit}
      onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }}
      onDragLeave={e => { if (e.currentTarget === e.target) setOver(false) }} onDrop={drop}>
      <input value={f.title} onChange={e => setF(s => ({ ...s, title: e.target.value }))} placeholder="Title" maxLength={120} autoFocus />
      <textarea rows={4} value={f.body} onChange={e => setF(s => ({ ...s, body: e.target.value }))} placeholder="What do people need to know?" />
      <div className="annrow">
        <label className="tpick"><span>Tag</span><select value={f.tag} onChange={e => setF(s => ({ ...s, tag: e.target.value as AnnTag }))}>{tags.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        {isHol && <>
          <label className="tpick"><span>First day off</span><input type="date" value={f.from} onChange={e => setF(s => ({ ...s, from: e.target.value }))} /></label>
          <label className="tpick"><span>Last day off</span><input type="date" value={f.to} onChange={e => setF(s => ({ ...s, to: e.target.value }))} /></label>
        </>}
      </div>
      {picked.length > 0 && (
        <ul className="annpicked">
          {picked.map((file, i) => <Picked key={`${file.name}-${file.size}`} file={file} onRemove={busy ? undefined : () => setPicked(p => p.filter((_, j) => j !== i))} />)}
        </ul>
      )}
      <input ref={input} type="file" multiple hidden accept={ATT_ACCEPT} onChange={e => { add(e.target.files); e.target.value = '' }} />
      <div className="annrow">
        <button className="btn ghost" type="button" onClick={() => input.current?.click()} disabled={!!busy || picked.length >= MAX_ATTACHMENTS}>Attach files</button>
        <small className="annhint">Pictures up to 15 MB, video up to 200 MB, PDF, Office, text or zip up to 25 MB. Up to {MAX_ATTACHMENTS}. You can also drop them here.</small>
      </div>
      <div className="annrow">
        {!isHol && <label className="annpin"><input type="checkbox" checked={f.pin} onChange={e => setF(s => ({ ...s, pin: e.target.checked }))} /> <span>Pin to the top</span></label>}
        <span style={{ flex: 1, fontSize: 'var(--fs-sm)', color: 'var(--mute)' }}>Posted as {me.person?.name}</span>
        <button className="btn ghost" type="button" onClick={onDone} disabled={!!busy}>Cancel</button>
        <button className="btn" type="submit" disabled={!!busy}>{busy ?? 'Post'}</button>
      </div>
    </form>
  )
}

const KIND_LABEL: Record<string, string> = { pdf: 'PDF', doc: 'Word', docx: 'Word', xls: 'Excel', xlsx: 'Excel', ppt: 'PowerPoint', pptx: 'PowerPoint', txt: 'Text', csv: 'CSV', zip: 'Zip' }
const fileLabel = (name: string) => KIND_LABEL[extOf(name)] ?? extOf(name).toUpperCase()

/* a file waiting to go up, with a preview when it is a picture */
function Picked({ file, onRemove }: { file: File; onRemove?: () => void }) {
  const kind = kindOf(typeFor(file))
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (kind !== 'image') return
    const u = URL.createObjectURL(file); setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file, kind])
  return (
    <li className="annfile">
      {url ? <img src={url} alt="" /> : <span className={`annico k-${kind}`}>{kind === 'video' ? '▶' : fileLabel(file.name)}</span>}
      <span className="annfname"><b>{file.name}</b><small>{sizeText(file.size)}</small></span>
      {onRemove && <button type="button" className="satbtn" onClick={onRemove} aria-label={`Remove ${file.name}`}>✕</button>}
    </li>
  )
}

/* pictures as a grid, video playable in place, other files as downloads */
function Attachments({ files }: { files: Attachment[] }) {
  const urls = useAttachmentUrls(files.map(f => f.path)).data ?? {}
  const images = files.filter(f => kindOf(f.type) === 'image')
  const videos = files.filter(f => kindOf(f.type) === 'video')
  const docs = files.filter(f => kindOf(f.type) !== 'image' && kindOf(f.type) !== 'video')
  return (
    <div className="annatt">
      {images.length > 0 && (
        <div className={`annimgs n${Math.min(images.length, 3)}`}>
          {images.map(f => (
            <a key={f.path} href={urls[f.path]} target="_blank" rel="noreferrer" className="annimg" title={f.name}>
              {urls[f.path] ? <img src={urls[f.path]} alt={f.name} loading="lazy" /> : <span className="annph" />}
            </a>
          ))}
        </div>
      )}
      {videos.map(f => (
        <div key={f.path} className="annvid">
          {urls[f.path] ? <video src={urls[f.path]} controls preload="metadata" playsInline /> : <span className="annph" />}
        </div>
      ))}
      {docs.length > 0 && (
        <ul className="annpicked">
          {docs.map(f => (
            <li key={f.path} className="annfile">
              <span className={`annico k-file`}>{fileLabel(f.name)}</span>
              <span className="annfname"><b>{f.name}</b><small>{sizeText(f.size)}</small></span>
              {urls[f.path] && <a className="satbtn" href={urls[f.path]} target="_blank" rel="noreferrer" download={f.name}>open</a>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
