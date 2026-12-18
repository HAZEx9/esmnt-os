// Quasar · designed and built by Haze
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import type { Person } from '../../domain/people'

/* What a chat message can hold besides words: emoji (a picker), GIFs (a link, or a search when
   a GIPHY key is set as VITE_GIPHY_KEY), and @mentions of people in the chat. A mention is kept
   in the text as "@Full Name", so it reads the same in notifications and anywhere else. */

/* ---------------------------------------------------------------- emoji */
const EMOJI: { name: string; list: [string, string][] }[] = [
  { name: 'Smileys', list: [
    ['😀', 'grin smile happy'], ['😄', 'smile happy laugh'], ['😂', 'joy laugh tears lol'], ['🤣', 'rofl laugh'], ['😊', 'blush smile'], ['🙂', 'smile'],
    ['😉', 'wink'], ['😍', 'love heart eyes'], ['🥰', 'love hearts'], ['😘', 'kiss'], ['😎', 'cool sunglasses'], ['🤩', 'star struck wow'],
    ['🤔', 'thinking hmm'], ['🤨', 'raised eyebrow'], ['😐', 'neutral'], ['😴', 'sleep tired'], ['😅', 'sweat smile phew'], ['😬', 'grimace awkward'],
    ['🙃', 'upside down'], ['😇', 'angel innocent'], ['🥳', 'party celebrate'], ['😢', 'sad cry'], ['😭', 'sob cry'], ['😤', 'huff angry'],
    ['😡', 'angry mad'], ['🤯', 'mind blown'], ['😱', 'scream shock'], ['🥲', 'smile tear'], ['🤗', 'hug'], ['🤫', 'shh quiet'],
    ['🙄', 'eye roll'], ['😮', 'wow surprised'], ['🤤', 'drool food'], ['🤒', 'sick'], ['🤝', 'handshake deal'], ['🫡', 'salute yes sir'],
  ] },
  { name: 'Hands', list: [
    ['👍', 'thumbs up yes ok like'], ['👎', 'thumbs down no'], ['👏', 'clap applause'], ['🙌', 'raise hands hooray'], ['🙏', 'pray thanks please'], ['👋', 'wave hi bye'],
    ['✌️', 'peace victory'], ['🤞', 'fingers crossed luck'], ['👌', 'ok perfect'], ['🤙', 'call me'], ['💪', 'strong muscle'], ['👀', 'eyes look'],
    ['☝️', 'point up one'], ['👉', 'point right'], ['✋', 'stop hand'], ['🫶', 'heart hands'],
  ] },
  { name: 'Hearts', list: [
    ['❤️', 'red heart love'], ['🧡', 'orange heart'], ['💛', 'yellow heart'], ['💚', 'green heart'], ['💙', 'blue heart'], ['💜', 'purple heart'],
    ['🖤', 'black heart'], ['🤍', 'white heart'], ['💔', 'broken heart'], ['💯', 'hundred 100'], ['🔥', 'fire lit hot'], ['✨', 'sparkles'],
  ] },
  { name: 'Work', list: [
    ['✅', 'check done yes'], ['❌', 'cross no wrong'], ['⚠️', 'warning'], ['📞', 'phone call'], ['☎️', 'telephone'], ['💰', 'money bag'],
    ['💵', 'dollar cash'], ['📈', 'chart up growth'], ['📉', 'chart down'], ['📊', 'bar chart'], ['🎯', 'target goal'], ['🏆', 'trophy win'],
    ['🥇', 'gold first'], ['🚀', 'rocket launch'], ['⏰', 'alarm clock time'], ['📅', 'calendar date'], ['📌', 'pin'], ['📝', 'memo note'],
    ['💻', 'laptop computer'], ['🎧', 'headset headphones'], ['☕', 'coffee break'], ['🍕', 'pizza food'], ['🎉', 'party tada celebrate'], ['🎂', 'birthday cake'],
  ] },
]
const RECENT = 'quasar:emojirecent'
const recent = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT) || '[]') } catch { return [] } }

export function EmojiPicker({ onPick }: { onPick: (e: string) => void }) {
  const [q, setQ] = useState('')
  const [rec, setRec] = useState(recent)
  const needle = q.trim().toLowerCase()
  const pick = (e: string) => {
    const next = [e, ...rec.filter(x => x !== e)].slice(0, 16)
    setRec(next)
    try { localStorage.setItem(RECENT, JSON.stringify(next)) } catch { /* private mode */ }
    onPick(e)
  }
  const groups = needle
    ? [{ name: 'Found', list: EMOJI.flatMap(g => g.list).filter(([, k]) => k.includes(needle)) }]
    : [...(rec.length ? [{ name: 'Recent', list: rec.map(e => [e, ''] as [string, string]) }] : []), ...EMOJI]
  return (
    <div className="cpop emojipop" role="dialog" aria-label="Emoji">
      <input className="cpsearch" autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search emoji" aria-label="Search emoji" />
      <div className="emojigrid">
        {groups.map(g => (
          <Fragment key={g.name}>
            <h4>{g.name}</h4>
            <div className="emojirow">
              {g.list.map(([e, k]) => <button type="button" key={g.name + e} onClick={() => pick(e)} title={k.split(' ')[0] || e} aria-label={k.split(' ')[0] || e}>{e}</button>)}
            </div>
          </Fragment>
        ))}
        {needle && !groups[0].list.length && <p className="muted">No emoji called "{q.trim()}".</p>}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- GIFs */
const GIPHY = import.meta.env.VITE_GIPHY_KEY as string | undefined
/* only GIPHY and Tenor: the site's security policy lets the page load pictures from these alone */
const GIF_HOSTS = /(^|\.)(giphy\.com|tenor\.com)$/i
/** an https link to a GIF or picture on GIPHY or Tenor, which the chat shows as the picture */
export function isGif(url: string) {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && GIF_HOSTS.test(u.hostname) && (/\.(gif|webp|png|jpe?g)$/i.test(u.pathname) || /\/media\//.test(u.pathname))
  } catch { return false }
}
/* a giphy.com page link → the GIF itself */
function gifOf(url: string) {
  const m = url.match(/giphy\.com\/(?:gifs|stickers)\/(?:[\w-]*-)?([A-Za-z0-9]+)\/?$/)
  return m ? `https://media.giphy.com/media/${m[1]}/giphy.gif` : url
}

interface Hit { id: string; small: string; url: string; title: string }
export function GifPicker({ onPick }: { onPick: (url: string) => void }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[]>([])
  const [busy, setBusy] = useState(false)
  const link = gifOf(q.trim())
  const pasted = /^https:\/\//.test(q.trim())
  useEffect(() => {
    if (!GIPHY || pasted) return
    const term = q.trim()
    const ctl = new AbortController()
    const t = setTimeout(async () => {
      setBusy(true)
      try {
        const path = term ? `search?q=${encodeURIComponent(term)}&` : 'trending?'
        const r = await fetch(`https://api.giphy.com/v1/gifs/${path}api_key=${GIPHY}&limit=24&rating=pg-13`, { signal: ctl.signal })
        const j = await r.json()
        setHits((j.data ?? []).map((g: { id: string; title: string; images: Record<string, { url: string }> }) => ({
          id: g.id, title: g.title, small: g.images.fixed_width_small?.url ?? g.images.fixed_width?.url, url: g.images.fixed_height?.url ?? g.images.original?.url,
        })))
      } catch { /* typing on; a newer search is coming */ } finally { setBusy(false) }
    }, term ? 300 : 0)
    return () => { clearTimeout(t); ctl.abort() }
  }, [q, pasted])
  return (
    <div className="cpop gifpop" role="dialog" aria-label="GIF">
      <input className="cpsearch" autoFocus value={q} onChange={e => setQ(e.target.value)}
        placeholder={GIPHY ? 'Search GIPHY, or paste a GIF link' : 'Paste a GIPHY or Tenor GIF link'} aria-label="GIF search or link"
        onKeyDown={e => { if (e.key === 'Enter' && pasted && isGif(link)) { e.preventDefault(); onPick(link) } }} />
      {pasted ? (
        isGif(link)
          ? <button type="button" className="gifprev" onClick={() => onPick(link)}><img src={link} alt="GIF preview" /><span>Send this GIF</span></button>
          : <p className="muted">That is not a GIPHY or Tenor GIF link. Open the GIF there, copy its address and paste it here.</p>
      ) : GIPHY ? (
        <div className="gifgrid">
          {hits.map(h => <button type="button" key={h.id} onClick={() => onPick(h.url)} title={h.title}><img src={h.small} alt={h.title} loading="lazy" /></button>)}
          {!busy && !hits.length && <p className="muted">Nothing found.</p>}
        </div>
      ) : (
        <p className="muted">Find a GIF on giphy.com or tenor.com, copy its link and paste it above.</p>
      )}
      {GIPHY && !pasted && <small className="giphyby">Powered by GIPHY</small>}
    </div>
  )
}

/* ---------------------------------------------------------------- mentions */
export type Who = Pick<Person, 'id' | 'name'> & { title?: string | null }
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** the people a message mentions, longest names first so "Omar Khalil" wins over "Omar" */
export function mentionsIn(body: string, people: Who[]): string[] {
  const out = new Set<string>()
  for (const p of [...people].sort((a, b) => b.name.length - a.name.length)) {
    if (new RegExp(`(^|[^\\w])@${esc(p.name)}(?![\\w])`, 'i').test(body)) out.add(p.id)
  }
  return [...out]
}
/** while typing: the "@abc" right before the caret, if there is one */
export function mentionAt(text: string, caret: number): { from: number; query: string } | null {
  const m = text.slice(0, caret).match(/(^|\s)@([^\s@]{0,24}(?: [^\s@]{0,24})?)$/)
  return m ? { from: caret - m[2].length - 1, query: m[2] } : null
}
export function MentionList({ people, query, active, onPick }: { people: Who[]; query: string; active: number; onPick: (p: Who) => void }) {
  return (
    <div className="cpop mentionpop" role="listbox" aria-label="Mention someone">
      {people.map((p, i) => (
        <button type="button" role="option" aria-selected={i === active} key={p.id} className={i === active ? 'on' : ''}
          onMouseDown={e => { e.preventDefault(); onPick(p) }}>
          <b>{highlight(p.name, query)}</b>{p.title && <small>{p.title}</small>}
        </button>
      ))}
    </div>
  )
}
const highlight = (name: string, q: string) => {
  const i = q ? name.toLowerCase().indexOf(q.toLowerCase()) : -1
  return i < 0 ? name : <>{name.slice(0, i)}<mark>{name.slice(i, i + q.length)}</mark>{name.slice(i + q.length)}</>
}
export const matchPeople = (people: Who[], q: string) => {
  const n = q.trim().toLowerCase()
  return people.filter(p => !n || p.name.toLowerCase().split(' ').some(w => w.startsWith(n)) || p.name.toLowerCase().startsWith(n))
    .sort((a, b) => a.name.localeCompare(b.name)).slice(0, 7)
}

/* ---------------------------------------------------------------- showing a message */
const URL_RE = /https:\/\/[^\s<>"']+/g
/** a message with its links clickable, GIFs shown and mentions marked (yours stand out) */
export function MessageBody({ body, people, me }: { body: string; people: Who[]; me: string }) {
  const parts = useMemo(() => split(body, people), [body, people])
  return (
    <>
      {parts.map((p, i) => p.kind === 'gif' ? <img key={i} className="msggif" src={p.text} alt="GIF" loading="lazy" />
        : p.kind === 'link' ? <a key={i} href={p.text} target="_blank" rel="noopener noreferrer">{p.text}</a>
        : p.kind === 'mention' ? <span key={i} className={`mention${p.id === me ? ' me' : ''}`}>@{p.text}</span>
        : <Fragment key={i}>{p.text}</Fragment>)}
    </>
  )
}
/** a message that is only a GIF is drawn without a bubble behind it */
export const onlyGif = (body: string) => { const t = body.trim(); return !/\s/.test(t) && isGif(gifOf(t)) }

type Part = { kind: 'text' | 'link' | 'gif' | 'mention'; text: string; id?: string }
function split(body: string, people: Who[]): Part[] {
  const out: Part[] = []
  let at = 0
  for (const m of body.matchAll(URL_RE)) {
    if (m.index! > at) out.push(...mentionParts(body.slice(at, m.index), people))
    const url = m[0].replace(/[),.!?]+$/, '')
    out.push({ kind: isGif(gifOf(url)) ? 'gif' : 'link', text: isGif(gifOf(url)) ? gifOf(url) : url })
    at = m.index! + url.length
  }
  if (at < body.length) out.push(...mentionParts(body.slice(at), people))
  return out
}
function mentionParts(text: string, people: Who[]): Part[] {
  if (!text.includes('@') || !people.length) return [{ kind: 'text', text }]
  const names = [...people].sort((a, b) => b.name.length - a.name.length)
  const re = new RegExp(`@(${names.map(p => esc(p.name)).join('|')})(?![\\w])`, 'gi')
  const out: Part[] = []
  let at = 0
  for (const m of text.matchAll(re)) {
    if (m.index! > at) out.push({ kind: 'text', text: text.slice(at, m.index) })
    const p = names.find(x => x.name.toLowerCase() === m[1].toLowerCase())!
    out.push({ kind: 'mention', text: p.name, id: p.id })
    at = m.index! + m[0].length
  }
  if (at < text.length) out.push({ kind: 'text', text: text.slice(at) })
  return out
}

/* a small pop-over that closes on a press outside it or Esc */
export function usePop<T extends string>() {
  const [open, setOpen] = useState<T | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(null) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(null) } }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key, true) }
  }, [open])
  return { open, setOpen, ref }
}
