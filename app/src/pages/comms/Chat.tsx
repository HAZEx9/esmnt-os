// Quasar · designed and built by Haze
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { Avatar } from '../../components/Avatar'
import { useSearchParams } from 'react-router'
import { useMe } from '../../lib/auth'
import { unreadBy, useChat, useGroups, useMessages, useReads, type Message } from '../../data/comms'
import { GLOBAL, GLOBAL_CHANNEL, dmKey, groupKey, kindOf, otherIn, teamChannels, type Channel, type Group } from '../../domain/comms'
import { Protected } from '../../components/Protected'
import { Icon } from '../../components/Icon'
import { ask } from '../../components/Ask'
import { toast } from '../../components/Toast'
import { PageSkeleton } from '../../components/Skeleton'
import { EmojiPicker, GifPicker, MentionList, MessageBody, matchPeople, mentionAt, mentionsIn, onlyGif, usePop, type Who } from './compose'
import { notifyMany } from '../../data/notices'
import '../../styles/comms.css'

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
function dayLabel(iso: string) {
  const d = new Date(iso), t = new Date(); t.setHours(0, 0, 0, 0)
  const diff = Math.round((t.getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000)
  return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
}
/* a narrow window works like the phone: the list, or one conversation with a way back */
const NARROW = '(max-width: 900px)'
const useNarrow = () => useSyncExternalStore(cb => { const m = matchMedia(NARROW); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) }, () => matchMedia(NARROW).matches)
function ago(iso: string) {
  const d = new Date(iso), t = new Date()
  return d.toDateString() === t.toDateString() ? time(iso) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
/** a name that has the search in it, or (from three letters on) a job title that starts with it */
const findsPerson = (p: { name: string; title?: string | null }, needle: string) =>
  p.name.toLowerCase().includes(needle) || (needle.length >= 3 && (p.title ?? '').toLowerCase().startsWith(needle))
const iconOf = (k: Channel['kind']) => (k === 'global' ? 'globe' : k === 'team' ? 'people' : 'chat')

/* Communication › Global. Everyone in the company, in one conversation; no one can leave it. */
export function Global({ phone = false, dock = false }: { phone?: boolean; dock?: boolean }) {
  const msgs = useMessages()
  const chat = useChat()
  if (!msgs.data) return <PageSkeleton />
  const body = (
    <div className={`chat solo${phone ? ' onphone' : ''} has`}>
      <Conversation c={GLOBAL_CHANNEL} messages={msgs.data.filter(m => m.channel === GLOBAL)} phone={phone} narrow={false} dock={dock}
        onBack={() => {}} onSend={b => chat.send(GLOBAL, b).catch(e => toast(e.message))} onSeen={() => chat.markRead(GLOBAL)} />
    </div>
  )
  return dock ? body : phone ? <Protected on className="fill">{body}</Protected> : <div className="page wide chatpage">{body}</div>
}

/* Communication › Chat. Your team chats (whoever runs the floor sees every team), groups
   anyone can start, and direct chats with anyone - found with the search bar. One
   conversation beside the list; on a phone or a narrow window, the list or the conversation. */
export function Chat({ phone = false, dock = false, withGlobal = false, sel, onSel }: {
  phone?: boolean
  /** list Global first, for the pop-up list of chats */
  withGlobal?: boolean
  /** drawn in the side panel: always one column, and the open chat is held by the panel, not the address */
  dock?: boolean; sel?: string | null; onSel?: (key: string | null) => void
}) {
  const me = useMe()
  const narrow = useNarrow() || phone || dock
  const [params, setParams] = useSearchParams()
  const held = onSel !== undefined
  const msgs = useMessages(), reads = useReads(), groupsQ = useGroups()
  const chat = useChat()
  const [q, setQ] = useState('')
  const [making, setMaking] = useState(false)
  const myId = me.person?.id ?? ''
  const name = (id: string | null) => me.everyone.find(p => p.id === id)?.name ?? 'Someone'

  const channels = useMemo(() => {
    const teams = teamChannels(me.people, myId, me.can.full)
    const groups: Channel[] = (groupsQ.data ?? []).map(g => ({ key: groupKey(g.id), kind: 'group', name: g.name }))
    const dms = new Set<string>()
    for (const m of msgs.data ?? []) if (kindOf(m.channel) === 'dm' && m.channel.slice(3).split(':').includes(myId)) dms.add(m.channel)
    const cur = held ? sel : params.get('c')
    if (cur && kindOf(cur) === 'dm') dms.add(cur)
    const direct: Channel[] = [...dms].map(k => ({ key: k, kind: 'dm', name: name(otherIn(k, myId)), with: otherIn(k, myId) }))
    return { teams, groups, direct }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.people, myId, me.can.full, msgs.data, groupsQ.data, params, held, sel])

  if (!msgs.data || !reads.data || !groupsQ.data) return <PageSkeleton />
  const all = [...channels.teams, ...channels.groups, ...channels.direct]
  const listed = withGlobal ? [GLOBAL_CHANNEL, ...all] : all
  const unread = unreadBy(msgs.data, reads.data, myId, k => listed.some(c => c.key === k))
  const last = new Map<string, Message>()
  for (const m of msgs.data) last.set(m.channel, m)
  const byLast = (a: Channel, b: Channel) => (last.get(b.key)?.created_at ?? '').localeCompare(last.get(a.key)?.created_at ?? '')
  channels.groups.sort(byLast); channels.direct.sort(byLast)

  const curKey = held ? sel ?? null : params.get('c')
  const current = all.find(c => c.key === curKey) ?? (narrow || making ? undefined : all.find(c => unread.get(c.key)) ?? all[0])
  const open = (key: string | null) => {
    setQ(''); setMaking(false)
    if (held) return onSel!(key)
    const next = new URLSearchParams(params)
    if (key) next.set('c', key); else next.delete('c')
    setParams(next, { replace: !!curKey && !!key })
  }

  const item = (c: Channel) => {
    const l = last.get(c.key), n = unread.get(c.key) ?? 0
    return (
      <button key={c.key} className={`chitem${current?.key === c.key && !making ? ' on' : ''}${n ? ' unread' : ''}`} onClick={() => open(c.key)} aria-current={current?.key === c.key}>
        {c.kind === 'dm' ? <Avatar id={c.with} name={c.name} size={34} /> : <span className={`chav k-${c.kind}`}><Icon name={iconOf(c.kind)} /></span>}
        <span className="chtext">
          <b>{c.name}</b>
          <small>{l ? `${l.author === myId ? 'You: ' : c.kind === 'dm' ? '' : `${name(l.author).split(' ')[0]}: `}${l.deleted ? 'Message taken back' : l.body}` : 'No messages yet'}</small>
        </span>
        <span className="chmeta">{l && <time>{ago(l.created_at)}</time>}{n > 0 && <i className="navcount">{n}</i>}</span>
      </button>
    )
  }

  /* the search: your chats whose name matches, then anyone in the company to start one with */
  const needle = q.trim().toLowerCase()
  const hitChats = needle ? listed.filter(c => c.name.toLowerCase().includes(needle)) : []
  const hitPeople = needle ? me.people.filter(p => p.id !== myId && findsPerson(p, needle)
    && !channels.direct.some(c => c.with === p.id)).sort((a, b) => a.name.localeCompare(b.name)) : []

  const list = (
    <aside className="chlist" aria-label="Conversations">
      <div className="chtools">
        <label className="chsearch">
          <Icon name="search" />
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search people and chats" aria-label="Search people and chats"
            onKeyDown={e => { if (e.key === 'Enter') { if (hitChats[0]) open(hitChats[0].key); else if (hitPeople[0]) open(dmKey(myId, hitPeople[0].id)) } if (e.key === 'Escape') setQ('') }} />
        </label>
        <button className={`btn newgroup${making ? ' on' : ''}`} onClick={() => { setMaking(m => !m); setQ('') }} aria-pressed={making} title="New group">
          <Icon name="plus" /><span>New group</span>
        </button>
      </div>
      {needle ? (
        <>
          {hitChats.length > 0 && <><h3>Chats</h3>{hitChats.map(item)}</>}
          {hitPeople.length > 0 && <><h3>People</h3>{hitPeople.map(p => (
            <button key={p.id} className="chitem" onClick={() => open(dmKey(myId, p.id))}>
              <Avatar id={p.id} name={p.name} size={34} />
              <span className="chtext"><b>{p.name}</b><small>{p.title || 'Start a chat'}</small></span>
              <span className="chmeta"><Icon name="chat" className="ic chgo" /></span>
            </button>
          ))}</>}
          {!hitChats.length && !hitPeople.length && <p className="bempty">Nobody called "{q.trim()}".</p>}
        </>
      ) : (
        <>
          {withGlobal && item(GLOBAL_CHANNEL)}
          {channels.teams.length > 0 && <><h3>Teams</h3>{channels.teams.map(item)}</>}
          <h3>Groups</h3>
          {channels.groups.length ? channels.groups.map(item) : <p className="bempty">No groups yet. Start one with New group.</p>}
          <h3>Direct messages</h3>
          {channels.direct.length ? channels.direct.map(item) : <p className="bempty">Search for someone to start a chat.</p>}
        </>
      )}
    </aside>
  )

  const group = current?.kind === 'group' ? groupsQ.data.find(g => groupKey(g.id) === current.key) : undefined
  const body = (
    <div className={`chat${phone ? ' onphone' : ''}${current || making ? ' has' : ''}`}>
      {(!narrow || (!current && !making)) && list}
      {making
        ? <NewGroup phone={narrow} onCancel={() => setMaking(false)} onMade={id => open(groupKey(id))} />
        : current
          ? <Conversation key={current.key} c={current} group={group} messages={msgs.data.filter(m => m.channel === current.key)} phone={phone} narrow={narrow} dock={dock}
              onBack={() => open(null)} onSend={b => chat.send(current.key, b).catch(e => toast(e.message))} onSeen={() => chat.markRead(current.key)} />
          : !narrow && <div className="chempty">Search for someone, or start a group.</div>}
    </div>
  )
  return dock ? body : phone ? <Protected on className="fill">{body}</Protected> : <div className="page wide chatpage">{body}</div>
}

/* ------------------------------------------------------------------ one chat, on its own */
/** the channel a key names, as this person sees it (null: not one of theirs, or gone) */
export function useChannel(key: string): Channel | null | undefined {
  const me = useMe()
  const groupsQ = useGroups()
  const myId = me.person?.id ?? ''
  const k = kindOf(key)
  if (k === 'global') return GLOBAL_CHANNEL
  if (k === 'dm') {
    const other = otherIn(key, myId)
    return key.slice(3).split(':').includes(myId) ? { key, kind: 'dm', name: me.everyone.find(p => p.id === other)?.name ?? 'Someone', with: other } : null
  }
  if (k === 'team') return teamChannels(me.people, myId, me.can.full).find(t => t.key === key) ?? null
  if (!groupsQ.data) return undefined
  const g = groupsQ.data.find(x => groupKey(x.id) === key)
  return g ? { key, kind: 'group', name: g.name } : null
}

/** a conversation without the page around it, for a chat window */
export function ChannelView({ chatKey }: { chatKey: string }) {
  const msgs = useMessages()
  const groupsQ = useGroups()
  const chat = useChat()
  const c = useChannel(chatKey)
  if (!msgs.data || c === undefined) return <PageSkeleton />
  if (!c) return <p className="chempty">This chat is no longer yours to see.</p>
  const group = c.kind === 'group' ? groupsQ.data?.find(g => groupKey(g.id) === c.key) : undefined
  return (
    <Conversation c={c} group={group} messages={msgs.data.filter(m => m.channel === c.key)} phone={false} narrow={false} dock
      onBack={() => {}} onSend={b => chat.send(c.key, b).catch(e => toast(e.message))} onSeen={() => chat.markRead(c.key)} />
  )
}

/* ------------------------------------------------------------------ a new group */
function NewGroup({ phone, onCancel, onMade }: { phone: boolean; onCancel: () => void; onMade: (id: string) => void }) {
  const me = useMe()
  const chat = useChat()
  const myId = me.person?.id ?? ''
  const [name, setName] = useState('')
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const needle = q.trim().toLowerCase()
  const people = me.people.filter(p => p.id !== myId && (!needle || findsPerson(p, needle))).sort((a, b) => a.name.localeCompare(b.name))
  const toggle = (id: string) => setPicked(x => (x.includes(id) ? x.filter(y => y !== id) : [...x, id]))
  async function make() {
    if (!name.trim() || !picked.length) return
    setBusy(true)
    try { const id = await chat.startGroup(name.trim(), picked); toast(`${name.trim()} started`); onMade(id) }
    catch (e) { toast((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <section className="conv newgroupform" aria-label="New group">
      <header className="convhead">
        {phone && <button className="iconbtn" aria-label="Back" onClick={onCancel}>‹</button>}
        <span className="chav k-group"><Icon name="chat" /></span>
        <div><b>New group</b><small>Name it and pick who is in it. You can add more people later.</small></div>
      </header>
      <div className="convscroll">
        <label className="field"><span>Group name</span><input value={name} onChange={e => setName(e.target.value)} maxLength={80} placeholder="Weekend rota" autoFocus /></label>
        {picked.length > 0 && (
          <div className="pickedchips">
            {picked.map(id => <button key={id} className="satbtn on" onClick={() => toggle(id)} aria-label={`Remove ${me.everyone.find(p => p.id === id)?.name}`}>{me.everyone.find(p => p.id === id)?.name} ✕</button>)}
          </div>
        )}
        <label className="chsearch wide"><Icon name="search" /><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search people to add" aria-label="Search people to add" /></label>
        <div className="peoplepick">
          {people.map(p => (
            <label key={p.id} className={`pickrow${picked.includes(p.id) ? ' on' : ''}`}>
              <input type="checkbox" checked={picked.includes(p.id)} onChange={() => toggle(p.id)} />
              <Avatar id={p.id} name={p.name} size={34} />
              <span className="chtext"><b>{p.name}</b><small>{p.title}</small></span>
            </label>
          ))}
          {!people.length && <p className="bempty">Nobody matches.</p>}
        </div>
      </div>
      <div className="composer">
        <span className="muted grow">{picked.length ? `${picked.length + 1} people, with you` : 'Pick at least one person'}</span>
        <button className="btn ghost" onClick={onCancel}>Cancel</button>
        <button className="btn" disabled={!name.trim() || !picked.length || busy} onClick={make}>Start group</button>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ one conversation */
function Conversation({ c, group, messages, phone, narrow, dock = false, onBack, onSend, onSeen }: {
  c: Channel; group?: Group; messages: Message[]; phone: boolean; narrow: boolean; dock?: boolean; onBack: () => void; onSend: (b: string) => void; onSeen: () => void
}) {
  const me = useMe()
  const chat = useChat()
  const myId = me.person?.id ?? ''
  const [text, setText] = useState('')
  const [editing, setEditing] = useState<Message | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const name = (id: string | null) => me.everyone.find(p => p.id === id)?.name ?? 'Someone'
  const person0 = (id?: string) => (id ? me.everyone.find(p => p.id === id) : undefined)

  /* who is in it, for the header */
  const members = c.kind === 'global' ? me.people.length
    : c.kind === 'team' ? me.people.filter(p => p.id === c.key.slice(5) || p.manager_id === c.key.slice(5)).length
    : group ? group.members.length : 2
  const sub = c.kind === 'dm' ? person0(c.with)?.title ?? ''
    : c.kind === 'global' ? `Everyone · ${members} people · no one can leave Global`
    : c.kind === 'group' && group ? group.members.map(id => (id === myId ? 'You' : name(id).split(' ')[0])).join(', ')
    : `${members} people`

  async function addPeople() {
    if (!group) return
    const out = me.people.filter(p => !group.members.includes(p.id))
    const v = await ask({ title: `Add to ${group.name}`, ok: 'Add', fields: [{ name: 'who', label: 'Who', type: 'select', required: true,
      options: [{ value: '', label: 'Choose…' }, ...out.map(p => ({ value: p.id, label: p.name }))] }] })
    if (v?.who) chat.addToGroup(group, [v.who]).then(() => toast(`${name(v.who)} added`)).catch(e => toast(e.message))
  }
  async function rename() {
    if (!group) return
    const v = await ask({ title: 'Rename the group', ok: 'Save', fields: [{ name: 'name', label: 'Name', required: true, value: group.name }] })
    if (v?.name.trim()) chat.renameGroup(group, v.name.trim()).catch(e => toast(e.message))
  }
  async function leave() {
    if (!group) return
    if (!(await ask({ title: `Leave ${group.name}?`, intro: 'You stop seeing its messages. Someone in it can add you back.', ok: 'Leave', fields: [] }))) return
    chat.leaveGroup(group).then(() => { toast(`You left ${group.name}`); onBack() }).catch(e => toast(e.message))
  }

  /* stay at the bottom as messages arrive; mark them read while you are looking */
  useLayoutEffect(() => { const s = scroller.current; if (s) s.scrollTop = s.scrollHeight }, [messages.length])
  useEffect(() => { onSeen() }, [messages.length]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!phone) box.current?.focus() }, [phone])

  /* who can be @mentioned here: the people in this chat */
  const inChat: Who[] = useMemo(() => {
    const ids = c.kind === 'global' ? null
      : c.kind === 'team' ? me.people.filter(p => p.id === c.key.slice(5) || p.manager_id === c.key.slice(5)).map(p => p.id)
      : c.kind === 'group' ? group?.members ?? []
      : [c.with ?? '', myId]
    return me.people.filter(p => !ids || ids.includes(p.id))
  }, [c, group, me.people, myId])
  const [mention, setMention] = useState<{ from: number; query: string } | null>(null)
  const [pick, setPick] = useState(0)
  const hits = mention ? matchPeople(inChat.filter(p => p.id !== myId), mention.query) : []
  const pop = usePop<'emoji' | 'gif'>()

  /* put text in at the caret (or replace a range), and keep typing after it */
  function insert(add: string, from?: number, to?: number) {
    const el = box.current
    const a = from ?? el?.selectionStart ?? text.length, b = to ?? el?.selectionEnd ?? text.length
    const next = text.slice(0, a) + add + text.slice(b)
    setText(next)
    setMention(mentionAt(next, a + add.length)); setPick(0)
    requestAnimationFrame(() => { if (!el) return; el.focus(); el.setSelectionRange(a + add.length, a + add.length); grow(el) })
  }
  const grow = (el: HTMLTextAreaElement) => { el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 160)}px` }
  const choose = (p: Who) => { if (mention) insert(`@${p.name} `, mention.from, mention.from + 1 + mention.query.length); setMention(null) }

  function send(b: string) {
    if (editing) { chat.edit(editing, b).catch(e => toast(e.message)); setEditing(null); return }
    onSend(b)
    /* in Global and team chats, the people you @mention hear about it (direct and group chats already tell everyone in them) */
    if (c.kind === 'global' || c.kind === 'team') {
      const who = mentionsIn(b, inChat).filter(id => id !== myId)
      if (who.length) notifyMany(who, 'chat', `${me.person?.name ?? 'Someone'} mentioned you in ${c.name}`, b.slice(0, 120),
        c.kind === 'global' ? '/comms/global' : `/comms/chat?c=${c.key}`).catch(() => {})
    }
  }
  function submit() {
    const b = text.trim()
    if (!b) return
    send(b)
    setText(''); setMention(null)
    if (box.current) { box.current.style.height = 'auto'; box.current.focus() }
  }
  const key = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (hits.length) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setPick(i => (i + 1) % hits.length); return }
      if (e.key === 'ArrowUp') { e.preventDefault(); setPick(i => (i - 1 + hits.length) % hits.length); return }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); choose(hits[Math.min(pick, hits.length - 1)]); return }
      if (e.key === 'Escape') { e.preventDefault(); setMention(null); return }
    }
    if (e.key === 'Enter' && !e.shiftKey && !phone) { e.preventDefault(); submit() }
    if (e.key === 'Escape' && editing) { setEditing(null); setText('') }
  }
  const typed = (el: HTMLTextAreaElement) => {
    setText(el.value); grow(el)
    const m = mentionAt(el.value, el.selectionStart ?? el.value.length)
    setMention(m); setPick(0)
  }

  /* group: a day heading when the day changes; name and avatar only when the author changes or 5 minutes pass */
  let lastDay = '', lastAuthor: string | null = null, lastAt = 0
  return (
    <section className="conv" aria-label={c.name}>
      <header className="convhead">
        {narrow && <button className="iconbtn" aria-label="Back to conversations" onClick={onBack}>‹</button>}
        {c.kind === 'dm' ? <Avatar id={c.with} name={c.name} size={34} /> : <span className={`chav k-${c.kind}`}><Icon name={iconOf(c.kind)} /></span>}
        <div className="convtitle"><b>{c.name}</b><small>{sub}</small></div>
        {group && !dock && (
          <div className="convact">
            <button className="btn mini ghost" onClick={addPeople}>Add people</button>
            <button className="btn mini ghost" onClick={rename}>Rename</button>
            <button className="btn mini danger" onClick={leave}>Leave</button>
          </div>
        )}
      </header>
      <div className="convscroll" ref={scroller}>
        {!messages.length && <p className="chempty">No messages yet. Say hello.</p>}
        {messages.map(m => {
          const day = new Date(m.created_at).toDateString(), t = new Date(m.created_at).getTime()
          const newDay = day !== lastDay
          const head = newDay || m.author !== lastAuthor || t - lastAt > 5 * 60000
          lastDay = day; lastAuthor = m.author; lastAt = t
          const mine = m.author === myId
          return (
            <div key={m.id}>
              {newDay && <div className="daysep"><span>{dayLabel(m.created_at)}</span></div>}
              <div className={`msg${mine ? ' mine' : ''}${head ? ' head' : ''}${m.deleted ? ' gone' : ''}`}>
                {!mine && (head ? <Avatar id={m.author} name={name(m.author)} size={28} /> : <span className="mav" />)}
                <div className="mbody">
                  {head && !mine && c.kind !== 'dm' && <b className="mwho">{name(m.author)}</b>}
                  <div className={`bubble${!m.deleted && onlyGif(m.body) ? ' gifonly' : ''}${!m.deleted && !mine && mentionsIn(m.body, [{ id: myId, name: me.person?.name ?? '\u0000' }]).length ? ' tome' : ''}`}>
                    {m.deleted ? <i>Message taken back</i> : <MessageBody body={m.body} people={me.people} me={myId} />}
                    <time>{time(m.created_at)}{m.edited_at && !m.deleted ? ' · edited' : ''}</time>
                  </div>
                  {mine && !m.deleted && (
                    <span className="mact">
                      <button onClick={() => { setEditing(m); setText(m.body); box.current?.focus() }}>Edit</button>
                      <button onClick={() => chat.unsend(m).catch(e => toast(e.message))}>Take back</button>
                    </span>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
      <form className="composer" onSubmit={e => { e.preventDefault(); submit() }}>
        {editing && <div className="editing">Editing your message <button type="button" className="linkbtn" onClick={() => { setEditing(null); setText('') }}>Cancel</button></div>}
        <div className="ctools" ref={pop.ref}>
          <button type="button" className={pop.open === 'emoji' ? 'on' : ''} onClick={() => pop.setOpen(o => (o === 'emoji' ? null : 'emoji'))} title="Emoji" aria-label="Emoji" aria-expanded={pop.open === 'emoji'}>😊</button>
          <button type="button" className={`gifbtn${pop.open === 'gif' ? ' on' : ''}`} onClick={() => pop.setOpen(o => (o === 'gif' ? null : 'gif'))} title="GIF" aria-label="GIF" aria-expanded={pop.open === 'gif'}><span>GIF</span></button>
          <button type="button" onClick={() => insert(text && !/\s$/.test(text.slice(0, box.current?.selectionStart ?? text.length)) ? ' @' : '@')} title="Mention someone" aria-label="Mention someone">@</button>
          {pop.open === 'emoji' && <EmojiPicker onPick={e => insert(e)} />}
          {pop.open === 'gif' && <GifPicker onPick={url => { pop.setOpen(null); send(url) }} />}
        </div>
        {hits.length > 0 && <MentionList people={hits} query={mention?.query ?? ''} active={Math.min(pick, hits.length - 1)} onPick={choose} />}
        <textarea ref={box} rows={1} value={text} maxLength={4000} placeholder={`Message ${c.kind === 'dm' ? c.name.split(' ')[0] : c.name}`}
          onChange={e => typed(e.target)} onKeyDown={key} onBlur={() => setTimeout(() => setMention(null), 150)} />
        <button className="btn" type="submit" disabled={!text.trim()}>{editing ? 'Save' : 'Send'}</button>
      </form>
    </section>
  )
}
